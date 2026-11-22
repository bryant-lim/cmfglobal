import { factories } from '@strapi/strapi'

const directoryCache: Map<string, { timestamp: number; data: any }> = 
  (global as any).__directoryCache || ((global as any).__directoryCache = new Map());
const DIRECTORY_CACHE_TTL = 60 * 1000; // 60 seconds

export default factories.createCoreController('api::profile.profile', ({ strapi }) => ({
  async me(ctx) {
    const user = ctx.state.user;
    if (!user) {
      console.log('⚠️ Me: No user in state');
      return ctx.unauthorized();
    }

    console.log('📊 [DASHBOARD SEARCH] User ID:', user.id);

    const profile = await strapi.db.query('api::profile.profile').findOne({
      where: { user: user.id },
      populate: ['portraitPhoto', 'incomeSlip']
    });

    if (!profile) {
      console.log('⚠️ [DASHBOARD SEARCH] Profile NOT FOUND for User ID:', user.id, '- falling back to user details');
      return { 
        data: {
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          email: user.email || '',
          phone: user.phone || '',
          companyName: user.companyName || '',
          country: user.country || 'China',
          passportNo: user.passportNo || '',
          gender: user.gender || '',
          tShirtSize: user.tShirtSize || '',
          wallet_records: [],
          tickets: []
        }
      };
    }

    console.log('✅ [DASHBOARD SEARCH] Profile Found. Member ID:', profile.memberId);

    // Fetch all membership records for this user
    const walletRecords = await strapi.db.query('api::membership-record.membership-record').findMany({
      where: { profile: profile.id },
      populate: ['membership_type']
    });

    const processedWallet = walletRecords.map(record => ({
      ...record,
      membershipCode: record.membershipCode || record.memberId || profile.memberId || 'CMF-000000'
    }));

    // Fetch all purchased tickets for this user (Attendees via Paid Orders)
    const tickets = await strapi.db.query('api::attendee.attendee').findMany({
      where: {
        order: {
          user: user.id,
          orderStatus: 'paid',
          type: 'ticket'
        }
      },
      populate: {
        event: true // Fetching the event document
      }
    });

    console.log(`🎟️ [DASHBOARD SEARCH] Found ${tickets.length} tickets for User ID ${user.id} using DB query.`);

    return { 
      data: {
        ...profile,
        wallet_records: processedWallet,
        tickets: tickets
      }
    };
  },

  async updateMe(ctx) {
    const user = ctx.state.user;
    if (!user) return ctx.unauthorized();

    // 1. Check Profile Edit Window from Global Settings
    try {
      const globalSetting: any = await strapi.db.query('api::global-setting.global-setting').findOne({});
      if (globalSetting?.profileEditStartDate || globalSetting?.profileEditEndDate) {
        const now = new Date();
        if (globalSetting.profileEditStartDate) {
          const start = new Date(globalSetting.profileEditStartDate);
          start.setHours(0, 0, 0, 0);
          if (now < start) {
            return ctx.forbidden('Profile editing is currently closed. Please contact the Person-In-Charge (PIC) to update your information.');
          }
        }
        if (globalSetting.profileEditEndDate) {
          const end = new Date(globalSetting.profileEditEndDate);
          end.setHours(23, 59, 59, 999);
          if (now > end) {
            return ctx.forbidden('Profile editing is currently closed. Please contact the Person-In-Charge (PIC) to update your information.');
          }
        }
      }
    } catch (dateErr: any) {
      console.warn('⚠️ Error checking profile edit window:', dateErr.message);
    }

    const { data } = ctx.request.body;
    
    // Find the profile for this user
    const profile: any = await strapi.db.query('api::profile.profile').findOne({
      where: { user: user.id },
      populate: ['portraitPhoto']
    });

    if (!profile) return ctx.notFound('Profile not found');

    // 2. Audit Logging - Detect changes
    const fieldLabels: Record<string, string> = {
      firstName: 'First Name',
      lastName: 'Last Name',
      chineseName: 'Chinese Name',
      phone: 'Phone Number',
      companyName: 'Company Name',
      designation: 'Designation',
      country: 'Country',
      gender: 'Gender',
      tShirtSize: 'T-Shirt Size',
      pastYearIncome: 'Past Year Income',
      portraitPhoto: 'Portrait Photo'
    };

    const changes: Array<{ fieldName: string; oldValue: string; newValue: string }> = [];

    const memberName = `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || user.username;
    const memberEmail = profile.email || user.email;
    const memberId = profile.memberId || 'N/A';

    for (const [key, label] of Object.entries(fieldLabels)) {
      if (key === 'portraitPhoto') {
        if (data.portraitPhoto && (!profile.portraitPhoto || data.portraitPhoto !== profile.portraitPhoto.id)) {
          changes.push({
            fieldName: label,
            oldValue: profile.portraitPhoto ? (profile.portraitPhoto.name || `Photo #${profile.portraitPhoto.id}`) : 'None',
            newValue: `Uploaded New Photo (ID: ${data.portraitPhoto})`
          });
        }
      } else if (data[key] !== undefined) {
        const oldVal = profile[key] !== null && profile[key] !== undefined ? String(profile[key]).trim() : '';
        const newVal = data[key] !== null && data[key] !== undefined ? String(data[key]).trim() : '';
        if (oldVal !== newVal) {
          changes.push({
            fieldName: label,
            oldValue: oldVal || '(empty)',
            newValue: newVal || '(empty)'
          });
        }
      }
    }

    const updatedProfile = await strapi.documents('api::profile.profile').update({
      documentId: profile.documentId,
      data: {
        ...data,
        user: user.id // Ensure it stays linked
      }
    });

    // Write audit log entries asynchronously
    if (changes.length > 0) {
      setImmediate(async () => {
        for (const change of changes) {
          try {
            await strapi.db.query('api::profile-audit-log.profile-audit-log').create({
              data: {
                memberId,
                memberName,
                memberEmail,
                fieldName: change.fieldName,
                oldValue: change.oldValue,
                newValue: change.newValue,
                user: user.id,
                profile: profile.id,
                createdAt: new Date(),
                updatedAt: new Date()
              }
            });
            console.log(`📝 Logged profile change for ${memberName} (${memberId}): ${change.fieldName}`);
          } catch (logErr: any) {
            console.error('❌ Failed to write profile audit log:', logErr.message);
          }
        }
      });
    }

    return { data: updatedProfile };
  },

  async testLogin(ctx) {
    try {
      const { email, password } = ctx.query as { email?: string; password?: string };
      if (!email || !password) return ctx.badRequest('Missing email or password in query');

      console.log('🧪 DIAGNOSTIC LOGIN TEST FOR:', email);

      const user: any = await strapi.query('plugin::users-permissions.user').findOne({
        where: { email: email.toLowerCase().trim() },
        populate: ['role']
      });

      if (!user) {
        console.log('❌ User not found in database:', email);
        return ctx.notFound('User not found in DB');
      }

      // Manual validate using correct service path
      const valid = await strapi.plugin('users-permissions').service('user').validatePassword(password, user.password);
      console.log(`🧪 Password valid for ${email}:`, valid);

      // Attempt JWT (Safely)
      let token = null;
      try {
        if (valid) {
          token = strapi.plugin('users-permissions').service('jwt').issue({ id: user.id });
          console.log(`✅ JWT Issued for ${email}`);
        }
      } catch (jwtErr) {
        console.error('❌ JWT Issue failed:', jwtErr.message);
      }

      return {
        userFound: true,
        id: user.id,
        email: user.email,
        role: user.role?.name || 'No Role',
        confirmed: user.confirmed,
        passwordValid: !!valid,
        jwt: token
      };
    } catch (err: any) {
      console.error('❌ Diagnostic Error:', err.message);
      return ctx.internalServerError(err.message);
    }
  },

  async directory(ctx) {
    try {
      const { locale, page = 1, pageSize = 20, search = '', type = '', year = '' } = ctx.query as any;
      const start = (parseInt(page) - 1) * parseInt(pageSize);
      const limit = parseInt(pageSize);

      console.log(`🔍 [DIRECTORY] Fetching members. Page: ${page}, Size: ${pageSize}, Search: "${search}", Type: "${type}", Year: "${year}"`);
      
      const cacheKey = `${locale || 'en'}_${page}_${pageSize}_${search}_${type}_${year}`;
      const cached = directoryCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < DIRECTORY_CACHE_TTL) {
        console.log('⚡ [DIRECTORY CACHE HIT]', cacheKey);
        return cached.data;
      }
      console.log('💾 [DIRECTORY CACHE MISS]', cacheKey);

      const searchFilter: any = {
        wallet_records: { id: { $notNull: true } }
      };

      if (search) {
        const words = search.trim().split(/\s+/).filter(Boolean);
        if (words.length > 1) {
          searchFilter.$and = words.map((w: string) => ({
            $or: [
              { firstName: { $contains: w } },
              { lastName: { $contains: w } },
              { chineseName: { $contains: w } },
              { memberId: { $contains: w } }
            ]
          }));
        } else {
          searchFilter.$or = [
            { firstName: { $contains: search } },
            { lastName: { $contains: search } },
            { chineseName: { $contains: search } },
            { memberId: { $contains: search } }
          ];
        }
      }

      const isAllType = !type || ['all', 'all awards', '所有奖项', '全部'].includes(String(type).trim().toLowerCase());
      if (!isAllType) {
        searchFilter.wallet_records = {
          ...searchFilter.wallet_records,
          membership_type: {
            $or: [
              { name: type },
              { nameZh: type }
            ]
          }
        };
      }

      const isAllYear = !year || ['all', 'all years', '所有年份', '全部'].includes(String(year).trim().toLowerCase());
      if (!isAllYear) {
        const numYear = parseInt(year);
        if (!isNaN(numYear)) {
          searchFilter.wallet_records = {
            ...searchFilter.wallet_records,
            $or: [
              { validFrom: { $gte: `${numYear}-01-01`, $lte: `${numYear}-12-31` } },
              { validUntil: { $gte: `${numYear}-01-01`, $lte: `${numYear}-12-31` } }
            ]
          };
        }
      }

      // Fetch all matching profiles with filter for global sorting
      const profiles = await strapi.db.query('api::profile.profile').findMany({
        where: searchFilter,
        populate: {
          portraitPhoto: true,
          wallet_records: {
            populate: {
              membership_type: true
            }
          }
        }
      });

      console.log(`🔍 [DIRECTORY] Found ${profiles.length} total profiles matching filter.`);

      const isZhLocale = locale === 'zh-Hans' || locale === 'cn' || locale === 'zh';
      const finalData = [];
      for (const p of profiles as any[]) {
        const history = [];
        for (const r of p.wallet_records || []) {
          if (!r.membership_type) continue;
          
          // Use in-memory localized name instantly without extra DB queries
          const typeName = (isZhLocale && r.membership_type.nameZh) 
            ? r.membership_type.nameZh 
            : r.membership_type.name;
          
          const now = new Date();
          const validUntil = r.validUntil ? new Date(r.validUntil) : null;
          const isExpired = validUntil && validUntil < now;
          const currentStatus = isExpired ? 'expired' : r.membershipStatus;
          
          history.push({
            year: r.validFrom ? new Date(r.validFrom).getFullYear() : (r.validUntil ? new Date(r.validUntil).getFullYear() : 'TBA'),
            type: typeName,
            status: currentStatus
          });
        }

        history.sort((a, b) => (typeof b.year === 'number' && typeof a.year === 'number') ? b.year - a.year : 0);

        // Active badges
        const activeBadges = history.filter(h => h.status === 'active').map(h => ({
          type: h.type,
          year: h.year,
          status: 'active'
        }));

        // If not renewed, take latest expired
        let displayBadges = activeBadges;
        if (displayBadges.length === 0 && history.length > 0) {
          const latestYear = history[0].year;
          displayBadges = history.filter(h => h.year === latestYear).map(h => ({
            type: h.type,
            year: h.year,
            status: 'expired'
          }));
        }

        // Deduplicate badges
        const uniqueBadges: any[] = [];
        const seenKeys = new Set();
        for (const b of displayBadges) {
          const k = `${b.type}_${b.year}_${b.status}`;
          if (!seenKeys.has(k)) {
            seenKeys.add(k);
            uniqueBadges.push(b);
          }
        }

        const hasActive = activeBadges.length > 0;

        finalData.push({
          id: p.id,
          documentId: p.documentId,
          firstName: p.firstName,
          lastName: p.lastName,
          chineseName: p.chineseName,
          memberId: p.memberId,
          portraitPhoto: p.portraitPhoto,
          badges: uniqueBadges,
          hasActive,
          membershipTypes: [...new Set(uniqueBadges.map(b => b.type))],
          membershipHistory: history
        });
      }

      // Sort: Active members first with asc membership ID, then inactive members with asc membership ID
      finalData.sort((a, b) => {
        if (b.hasActive !== a.hasActive) {
          return (b.hasActive ? 1 : 0) - (a.hasActive ? 1 : 0);
        }
        const idA = a.memberId || 'ZZZZZZ';
        const idB = b.memberId || 'ZZZZZZ';
        return idA.localeCompare(idB, undefined, { numeric: true });
      });

      const totalCount = finalData.length;
      const paginatedData = finalData.slice(start, start + limit);

      const responsePayload = { 
        data: paginatedData,
        meta: {
          pagination: {
            page: parseInt(page),
            pageSize: limit,
            pageCount: Math.ceil(totalCount / limit) || 1,
            total: totalCount
          }
        }
      };

      if (directoryCache.size > 100) directoryCache.clear();
      directoryCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });

      return responsePayload;
    } catch (err: any) {
       console.error('❌ [DIRECTORY] Error:', err.message);
       return ctx.internalServerError(err.message);
    }
  },

  async registerPublicMember(ctx) {
    const { firstName, lastName, email, phone } = ctx.request.body;

    if (!firstName || !lastName || !email || !phone) {
      return ctx.badRequest('Missing required fields');
    }

    // 1. Check if user already exists
    const existingUser = await strapi.query('plugin::users-permissions.user').findOne({
      where: { email: email.toLowerCase().trim() }
    });
    if (existingUser) return ctx.badRequest('Email already registered');

    // 2. Check if profile with phone exists
    const existingProfile = await strapi.db.query('api::profile.profile').findOne({
      where: { phone: phone.trim() }
    });
    if (existingProfile) return ctx.badRequest('Phone number already registered');

    // 3. Generate Random Password
    const tempPassword = Math.random().toString(36).slice(-8).toUpperCase() + '!' + Math.floor(Math.random() * 99);

    try {
      // 4. Create User
      const authenticatedRole = await strapi.query('plugin::users-permissions.role').findOne({ where: { type: 'authenticated' } });
      console.log(`👤 creating user with role ID: ${authenticatedRole.id} for ${email}`);

      const newUser: any = await strapi.plugin('users-permissions').service('user').add({
        email: email.toLowerCase().trim(),
        username: email.toLowerCase().trim(),
        password: tempPassword,
        role: authenticatedRole.id,
        confirmed: true,
      });

      console.log(`✅ User created successfully! ID: ${newUser?.id}`);

      // 5. Create Profile
      const profile = await strapi.documents('api::profile.profile').create({
        data: {
          firstName,
          lastName,
          email: email.toLowerCase().trim(),
          phone: phone.trim(),
          companyName: 'Individual',
          designation: 'Member',
          passportNo: 'TBA',
          country: 'Malaysia',
          user: newUser.id,
        }
      });
      console.log(`✅ Profile created for user ID: ${newUser.id}`);

      // 6. Send Welcome Email
      try {
        await strapi.plugin('email').service('email').send({
          to: email,
          from: process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud',
          subject: 'Welcome to CMF Global Community - Your Access Details',
          text: `Dear ${firstName},\n\nWelcome to the CMF Global community!\n\nYour account has been successfully created. You can log in to the member portal using the following credentials:\n\nEmail: ${email}\nPassword: ${tempPassword}\n\nPlease log in and update your profile at your earliest convenience.\n\nBest Regards,\nCMF Global Team`,
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
              <h1 style="color: #E63946;">Welcome to CMF Global!</h1>
              <p>Dear <strong>${firstName}</strong>,</p>
              <p>Your account has been successfully created. You can now access the CMF Member Portal.</p>
              <div style="background: #F8F9FA; padding: 15px; border-radius: 10px; margin: 20px 0;">
                <p style="margin: 0;"><strong>Username:</strong> ${email}</p>
                <p style="margin: 5px 0 0 0;"><strong>Temporary Password:</strong> <span style="color: #E63946; font-family: monospace;">${tempPassword}</span></p>
              </div>
              <p>Please log in and update your password and profile details.</p>
              <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/en/login" style="display: inline-block; padding: 10px 20px; background: #E63946; color: #fff; text-decoration: none; border-radius: 5px; font-weight: bold;">Log In to Portal</a>
              <p style="margin-top: 30px; font-size: 12px; color: #999;">If you did not request this account, please ignore this email.</p>
            </div>
          `
        });
        console.log(`📧 Welcome email sent to ${email}`);
      } catch (emailErr) {
        console.error('❌ Email sending failed during registration:', emailErr.message);
        // We don't fail the request if email fails, user is created but might need password reset
      }

      return { success: true, message: 'Registration successful' };
    } catch (err: any) {
      console.error('❌ Registration Logic Error:', err.message);
      return ctx.internalServerError('Failed to create account. Please try again later.');
    }
  },

  async pendingApprovals(ctx) {
    const authHeader = ctx.request.header.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ctx.unauthorized('No authorization token provided');
    }
    const token = authHeader.split(' ')[1];
    
    let payload;
    try {
      payload = await strapi.plugin('users-permissions').service('jwt').verify(token);
    } catch (err) {
      return ctx.unauthorized('Invalid or expired token');
    }

    if (!payload || !payload.id) {
      return ctx.unauthorized('Invalid token payload');
    }

    const userWithRole = await strapi.query('plugin::users-permissions.user').findOne({
      where: { id: payload.id },
      populate: ['role']
    });
    
    if (!userWithRole) {
      return ctx.unauthorized('User not found');
    }

    const isAdmin = userWithRole?.role?.name === 'Admin' || userWithRole?.role?.type === 'admin';
    if (!isAdmin) {
      return ctx.unauthorized('Access denied');
    }

    const pendingRecords = await strapi.db.query('api::membership-record.membership-record').findMany({
      where: { membershipStatus: 'pending_approval' },
      populate: {
        profile: {
          populate: {
            portraitPhoto: true,
            incomeSlip: true
          }
        },
        membership_type: true,
        user: true
      }
    });

    return { data: pendingRecords };
  },

  async adminProfiles(ctx) {
    const authHeader = ctx.request.header.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ctx.unauthorized('No authorization token provided');
    }
    const token = authHeader.split(' ')[1];
    
    let payload;
    try {
      payload = await strapi.plugin('users-permissions').service('jwt').verify(token);
    } catch (err) {
      return ctx.unauthorized('Invalid or expired token');
    }

    if (!payload || !payload.id) {
      return ctx.unauthorized('Invalid token payload');
    }

    const userWithRole = await strapi.query('plugin::users-permissions.user').findOne({
      where: { id: payload.id },
      populate: ['role']
    });
    
    if (!userWithRole) {
      return ctx.unauthorized('User not found');
    }

    const isAdmin = userWithRole?.role?.name === 'Admin' || userWithRole?.role?.type === 'admin';
    if (!isAdmin) {
      return ctx.unauthorized('Access denied');
    }

    const profiles = await strapi.db.query('api::profile.profile').findMany({
      orderBy: { memberId: 'asc' },
      populate: {
        portraitPhoto: true,
        incomeSlip: true,
        user: true,
        wallet_records: {
          populate: {
            membership_type: true,
            order: true
          }
        }
      }
    });

    return { data: profiles };
  },

  async approveMemberships(ctx) {
    const authHeader = ctx.request.header.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ctx.unauthorized('No authorization token provided');
    }
    const token = authHeader.split(' ')[1];
    
    let payload;
    try {
      payload = await strapi.plugin('users-permissions').service('jwt').verify(token);
    } catch (err) {
      return ctx.unauthorized('Invalid or expired token');
    }

    if (!payload || !payload.id) {
      return ctx.unauthorized('Invalid token payload');
    }

    const userWithRole = await strapi.query('plugin::users-permissions.user').findOne({
      where: { id: payload.id },
      populate: ['role']
    });
    
    if (!userWithRole) {
      return ctx.unauthorized('User not found');
    }

    const isAdmin = userWithRole?.role?.name === 'Admin' || userWithRole?.role?.type === 'admin';
    if (!isAdmin) return ctx.unauthorized('Access denied');

    const { ids } = ctx.request.body as { ids: number[] };
    if (!ids || !Array.isArray(ids)) {
      return ctx.badRequest('Missing or invalid membership record IDs');
    }

    const approvedCount = [];
    for (const recordId of ids) {
      const record = await strapi.db.query('api::membership-record.membership-record').findOne({
        where: { id: recordId },
        populate: ['membership_type', 'profile', 'user']
      });

      if (record && record.membershipStatus === 'pending_approval') {
        const now = new Date();
        const validFrom = now.toISOString().split('T')[0];
        
        const validityMonths = record.membership_type?.validityMonths || 12;
        const expiryDate = new Date(now);
        expiryDate.setMonth(expiryDate.getMonth() + validityMonths);
        const validUntil = expiryDate.toISOString().split('T')[0];

        await strapi.db.query('api::membership-record.membership-record').update({
          where: { id: recordId },
          data: {
            membershipStatus: 'active',
            validFrom,
            validUntil
          }
        });
        approvedCount.push(recordId);

        // Send Membership Approved Email
        setImmediate(async () => {
          try {
            const notificationService: any = strapi.service('api::order.notification');
            if (notificationService?.sendMembershipApprovedEmail) {
              await notificationService.sendMembershipApprovedEmail({
                applicantEmail: record.profile?.email || record.user?.email,
                applicantName: `${record.profile?.firstName || ''} ${record.profile?.lastName || ''}`.trim() || 'Valued Member',
                awardName: record.membership_type?.name || record.name || 'CMF Global Award',
                memberId: record.membershipCode || record.profile?.memberId || 'N/A',
                validFrom,
                validUntil
              });
            }
          } catch (e: any) {
            console.error('Failed to send approval email:', e.message);
          }
        });
      }
    }

    return { success: true, approvedCount };
  },

  async rejectMemberships(ctx) {
    const authHeader = ctx.request.header.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ctx.unauthorized('No authorization token provided');
    }
    const token = authHeader.split(' ')[1];
    
    let payload;
    try {
      payload = await strapi.plugin('users-permissions').service('jwt').verify(token);
    } catch (err) {
      return ctx.unauthorized('Invalid or expired token');
    }

    if (!payload || !payload.id) {
      return ctx.unauthorized('Invalid token payload');
    }

    const userWithRole = await strapi.query('plugin::users-permissions.user').findOne({
      where: { id: payload.id },
      populate: ['role']
    });
    
    if (!userWithRole) {
      return ctx.unauthorized('User not found');
    }

    const isAdmin = userWithRole?.role?.name === 'Admin' || userWithRole?.role?.type === 'admin';
    if (!isAdmin) return ctx.unauthorized('Access denied');

    const { ids, reason } = ctx.request.body as { ids: number[]; reason?: string };
    if (!ids || !Array.isArray(ids)) {
      return ctx.badRequest('Missing or invalid membership record IDs');
    }

    const rejectedCount = [];
    for (const recordId of ids) {
      const record = await strapi.db.query('api::membership-record.membership-record').findOne({
        where: { id: recordId },
        populate: ['membership_type', 'profile', 'user']
      });

      if (record && record.membershipStatus === 'pending_approval') {
        await strapi.db.query('api::membership-record.membership-record').update({
          where: { id: recordId },
          data: {
            membershipStatus: 'rejected'
          }
        });
        rejectedCount.push(recordId);

        // Send Membership Rejected Email
        setImmediate(async () => {
          try {
            const notificationService: any = strapi.service('api::order.notification');
            if (notificationService?.sendMembershipRejectedEmail) {
              await notificationService.sendMembershipRejectedEmail({
                applicantEmail: record.profile?.email || record.user?.email,
                applicantName: `${record.profile?.firstName || ''} ${record.profile?.lastName || ''}`.trim() || 'Valued Member',
                awardName: record.membership_type?.name || record.name || 'CMF Global Award',
                reason
              });
            }
          } catch (e: any) {
            console.error('Failed to send rejection email:', e.message);
          }
        });
      }
    }

    return { success: true, rejectedCount };
  },

  async auditLogs(ctx) {
    const authHeader = ctx.request.header.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ctx.unauthorized('No authorization token provided');
    }
    const token = authHeader.split(' ')[1];
    
    let payload;
    try {
      payload = await strapi.plugin('users-permissions').service('jwt').verify(token);
    } catch (err) {
      return ctx.unauthorized('Invalid or expired token');
    }

    if (!payload || !payload.id) {
      return ctx.unauthorized('Invalid token payload');
    }

    const userWithRole = await strapi.query('plugin::users-permissions.user').findOne({
      where: { id: payload.id },
      populate: ['role']
    });
    
    if (!userWithRole) {
      return ctx.unauthorized('User not found');
    }

    const roleName = (userWithRole?.role?.name || '').toLowerCase();
    const isAdmin = roleName.includes('admin') || userWithRole?.role?.type === 'admin' || userWithRole?.email === 'admin@cmfglobal.com' || userWithRole?.email === 'bryant@creativatestudio.cloud';
    if (!isAdmin) {
      return ctx.forbidden('Access denied');
    }

    const { search, field, startDate, endDate } = ctx.query as any;

    let where: any = {};

    if (field && field !== 'all') {
      where.fieldName = field;
    }

    if (startDate && endDate) {
      where.createdAt = {
        $gte: new Date(startDate + 'T00:00:00.000Z'),
        $lte: new Date(endDate + 'T23:59:59.999Z')
      };
    } else if (startDate) {
      where.createdAt = { $gte: new Date(startDate + 'T00:00:00.000Z') };
    } else if (endDate) {
      where.createdAt = { $lte: new Date(endDate + 'T23:59:59.999Z') };
    }

    const logs = await strapi.db.query('api::profile-audit-log.profile-audit-log').findMany({
      where,
      orderBy: { id: 'desc' },
      limit: 1000
    });

    let filtered = logs;
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = logs.filter((l: any) => 
        (l.memberName && l.memberName.toLowerCase().includes(q)) ||
        (l.memberEmail && l.memberEmail.toLowerCase().includes(q)) ||
        (l.memberId && l.memberId.toLowerCase().includes(q)) ||
        (l.fieldName && l.fieldName.toLowerCase().includes(q)) ||
        (l.oldValue && l.oldValue.toLowerCase().includes(q)) ||
        (l.newValue && l.newValue.toLowerCase().includes(q))
      );
    }

    return { data: filtered };
  }
}));
