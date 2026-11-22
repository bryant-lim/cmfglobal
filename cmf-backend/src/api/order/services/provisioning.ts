const bcrypt = require('bcryptjs');

export default ({ strapi }) => ({
    async provisionOrder(orderId) {
    try {
      console.log('🏗️ Final Identity-Aware Provisioning Logic:', orderId);
      
      const results: any = await strapi.documents('api::order.order').findMany({
        filters: { id: orderId },
        populate: ['membership_type', 'event', 'user']
      });

      const orderData = results[0];
      if (!orderData) return null;

      let paymentDetails = orderData.paymentDetails;
      if (typeof paymentDetails === 'string') {
        try { paymentDetails = JSON.parse(paymentDetails); } catch (e) {}
      }
      paymentDetails = paymentDetails || {};

      // 🛑 IDEMPOTENCY CHECK 1: Is this order already paid and fully fulfilled?
      let alreadyFulfilled = false;
      if (orderData.type === 'ticket') {
        const existingAttendees = await strapi.db.query('api::attendee.attendee').findMany({
          where: { order: orderId }
        });
        if (existingAttendees && existingAttendees.length > 0) {
          if (orderData.paymentMethod === 'offline') {
            alreadyFulfilled = !!paymentDetails.ticketsSent;
          } else {
            alreadyFulfilled = true;
          }
        }
      } else if (orderData.type === 'membership') {
        const existingRecord = await strapi.db.query('api::membership-record.membership-record').findOne({
          where: { order: orderId }
        });
        if (existingRecord) {
          if (orderData.paymentMethod === 'offline') {
            alreadyFulfilled = !!paymentDetails.offlinePaymentConfirmedSent;
          } else {
            alreadyFulfilled = true;
          }
        }
      }

      if (orderData.orderStatus === 'paid' && alreadyFulfilled) {
        console.log(`⚠️ Order ${orderId} is already marked as PAID and fully fulfilled. Skipping duplicate provisioning.`);
        return orderData;
      }

      console.log(`📦 Order Type Detected: "${orderData.type}" for Order ID: ${orderId}`);

      // Ensure orderStatus is paid via direct DB query (avoids recursive document lifecycle loops)
      if (orderData.orderStatus !== 'paid') {
        await strapi.db.query('api::order.order').update({
          where: { id: orderData.id },
          data: { orderStatus: 'paid' }
        });
      }

      if (orderData.type === 'membership') {
        // 🛑 IDEMPOTENCY CHECK 2: Do we already have a record for this order?
        const existingRecord = await strapi.db.query('api::membership-record.membership-record').findOne({
          where: { order: orderId }
        });

        if (existingRecord) {
          console.log(`⚠️ Membership record already exists for Order ${orderId}. Skipping creation.`);
          if (orderData.paymentMethod === 'offline' && !paymentDetails.offlinePaymentConfirmedSent) {
            paymentDetails.offlinePaymentConfirmedSent = true;
            await strapi.db.query('api::order.order').update({
              where: { id: orderData.id },
              data: { paymentDetails }
            });

            try {
              const notificationService: any = strapi.service('api::order.notification');
              if (notificationService?.sendOfflineAwardPaymentConfirmedEmail) {
                await notificationService.sendOfflineAwardPaymentConfirmedEmail({
                  applicantEmail: orderData.buyerEmail,
                  applicantName: `${orderData.buyerFirstName} ${orderData.buyerLastName}`.trim(),
                  awardName: orderData.membership_type?.name || existingRecord.name || 'CMF Global Award',
                  refNo: orderData.refNo,
                  amount: orderData.amountPaid,
                  currency: orderData.currency || 'USD'
                });
              }
            } catch (emailErr: any) {
              console.error('❌ Failed to send offline payment confirmed email:', emailErr.message);
            }
          }
          return orderData;
        }

        let enrollmentData = orderData.enrollmentData;
        if (typeof enrollmentData === 'string') {
          try {
            enrollmentData = JSON.parse(enrollmentData);
          } catch (e) {
            console.error('❌ Failed to parse enrollmentData JSON:', e);
          }
        }
        enrollmentData = enrollmentData || {};

        let billing = orderData.buyerBillingAddress;
        if (typeof billing === 'string') {
          try {
            billing = JSON.parse(billing);
          } catch (e) {
            billing = {};
          }
        }
        billing = billing || {};

        const tempPassword = `CMF${Math.floor(10000000 + Math.random() * 89999999)}`;
        const cleanEmail = orderData.buyerEmail.toLowerCase().trim();
        
        // ... (User logic remains same)
        const roles = await strapi.db.query('plugin::users-permissions.role').findMany({
          where: { type: 'authenticated' }
        });
        const roleId = roles[0]?.id || 1;

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(tempPassword, salt);

        let user: any = await strapi.query('plugin::users-permissions.user').findOne({
          where: { email: cleanEmail }
        });

        if (!user) {
          user = await strapi.query('plugin::users-permissions.user').create({
            data: {
              username: cleanEmail,
              email: cleanEmail,
              password: hashedPassword,
              confirmed: true,
              role: roleId,
              mustChangePassword: true
            }
          });
          console.log('👤 New User Provisioned');
        } else {
          await strapi.db.query('plugin::users-permissions.user').update({
            where: { id: user.id },
            data: { password: hashedPassword, role: roleId, confirmed: true, mustChangePassword: true }
          });
          console.log('✅ Existing User Credentials Updated');
        }

        // 🟢 FIX: Ensure the Order is linked to this user so it shows in "My Orders" via direct query
        if (user && !orderData.user) {
          await strapi.db.query('api::order.order').update({
            where: { id: orderData.id },
            data: { user: user.id }
          });
          console.log('🔗 Order Linked to User for Dashboard Visibility');
        }

        let safeIncome: number | null = null;
        if (enrollmentData.pastYearIncome) {
          const parsed = parseFloat(enrollmentData.pastYearIncome);
          if (!isNaN(parsed) && isFinite(parsed)) {
            safeIncome = Math.min(parsed, 999999999999999);
          }
        }

        if (user) {
          // 2. Handle Personal Profile (Identity Anchor)
          let profile = await strapi.db.query('api::profile.profile').findOne({
            where: { user: user.id }
          });

          if (!profile) {
            profile = await strapi.db.query('api::profile.profile').create({
              data: {
                firstName: orderData.buyerFirstName,
                lastName: orderData.buyerLastName,
                chineseName: orderData.buyerChineseName,
                email: cleanEmail,
                phone: orderData.buyerPhone,
                gender: orderData.gender,
                tShirtSize: orderData.tShirtSize,
                companyName: orderData.buyerCompanyName,
                designation: enrollmentData.designation,
                passportNo: enrollmentData.passportNo,
                country: enrollmentData.country,
                pastYearIncome: safeIncome,
                billingName: billing.name || '',
                billingEmail: billing.email || '',
                billingPhone: billing.phone || '',
                billingCountry: billing.country || '',
                billingAddress: billing.address || '',
                portraitPhoto: enrollmentData.portraitPhotoId,
                incomeSlip: enrollmentData.incomeSlipId,
                user: user.id
              }
            });
            console.log('👤 New Profile Created for User');
          } else {
            // Update existing profile with new logistics info
            await strapi.db.query('api::profile.profile').update({
              where: { id: profile.id },
              data: {
                firstName: orderData.buyerFirstName,
                lastName: orderData.buyerLastName,
                chineseName: orderData.buyerChineseName,
                phone: orderData.buyerPhone,
                gender: orderData.gender,
                tShirtSize: orderData.tShirtSize,
                companyName: orderData.buyerCompanyName,
                designation: enrollmentData.designation,
                passportNo: enrollmentData.passportNo,
                country: enrollmentData.country,
                pastYearIncome: safeIncome,
                portraitPhoto: enrollmentData.portraitPhotoId,
                incomeSlip: enrollmentData.incomeSlipId
              }
            });
            console.log('👤 Existing Profile Updated with Order Details');
          }

          // 3. Handle Membership Record (The "Pass")
          let memberIdStr = profile.memberId;
          let isRenewal = !!memberIdStr; // If they already have a memberId, it's a renewal/returning member

          if (!memberIdStr) {
            console.log('🆔 No existing Member ID on profile. Generating new identity...');
            
            const allProfiles: any = await strapi.db.query('api::profile.profile').findMany({
               where: { memberId: { $null: false } }
            });
            
            let nextNumber = 1;
            allProfiles.forEach((p: any) => {
              const match = p.memberId.match(/CMF-(\d+)/);
              if (match) {
                const num = parseInt(match[1], 10);
                if (num >= nextNumber) nextNumber = num + 1;
              }
            });

            memberIdStr = `CMF-${nextNumber.toString().padStart(6, '0')}`;
            
            await strapi.db.query('api::profile.profile').update({
              where: { id: profile.id },
              data: { memberId: memberIdStr }
            });
            console.log('✅ Identity Permanently Locked to Profile:', memberIdStr);
          } else {
            console.log('✅ Reusing Existing Persistent Identity:', memberIdStr);
          }

          // Calculate dates for renewals
          let validFrom = null;
          let validUntil = null;
          let status = 'pending_approval';

          if (isRenewal) {
            console.log('♻️ Auto-activating Renewal...');
            const now = new Date();
            validFrom = now.toISOString().split('T')[0];
            
            const validityMonths = orderData.membership_type?.validityMonths || 12;
            const expiryDate = new Date(now);
            expiryDate.setMonth(expiryDate.getMonth() + validityMonths);
            validUntil = expiryDate.toISOString().split('T')[0];
            status = 'active';

            // Also update the order for record keeping via direct query
            await strapi.db.query('api::order.order').update({
              where: { id: orderData.id },
              data: { validFrom, validUntil }
            });
          }

          // Generate the Card Pass - NOW LINKED TO THE ORDER ID
          const membershipTypeDocId = orderData.membership_type?.documentId;
          const passYear = validFrom ? new Date(validFrom).getFullYear() : new Date().getFullYear();
          await strapi.documents('api::membership-record.membership-record').create({
            data: {
              name: `${passYear} - ${orderData.membership_type?.name}`,
              membershipCode: memberIdStr,
              validFrom: validFrom,
              validUntil: validUntil,
              membershipStatus: status,
              membership_type: membershipTypeDocId,
              user: user.id,
              profile: profile.id,
              order: orderData.documentId || orderData.id
            } as any
          });

          console.log('🎟️ NEW MEMBERSHIP PASS ISSUED UNDER ID:', memberIdStr);
          try {
            await strapi.service('api::order.notification').sendWelcomeEmail(cleanEmail, tempPassword);
          } catch (emailErr: any) {
            console.error('❌ Failed to send welcome email:', emailErr.message);
          }
        }
      } else if (orderData.type === 'ticket') {
        console.log('🎫 Provisioning Tickets for Order:', orderId);
        
        // 🟢 NEW: Identity-Aware Provisioning for Ticket Buyers
        const cleanEmail = orderData.buyerEmail.toLowerCase().trim();
        const tempPassword = `CMF${Math.floor(10000000 + Math.random() * 89999999)}`;
        
        const roles = await strapi.db.query('plugin::users-permissions.role').findMany({
          where: { type: 'authenticated' }
        });
        const roleId = roles[0]?.id || 1;

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(tempPassword, salt);

        let user: any = await strapi.query('plugin::users-permissions.user').findOne({
          where: { email: cleanEmail }
        });

        let isNewUser = false;
        if (!user) {
          user = await strapi.query('plugin::users-permissions.user').create({
            data: {
              username: cleanEmail,
              email: cleanEmail,
              password: hashedPassword,
              confirmed: true,
              role: roleId,
              mustChangePassword: true
            }
          });
          isNewUser = true;
          console.log('👤 New User Account Created for Ticket Buyer');
        }

        // 🔗 Link Order to User via direct query
        if (user && !orderData.user) {
          await strapi.db.query('api::order.order').update({
            where: { id: orderData.id },
            data: { user: user.id }
          });
          console.log('🔗 Ticket Order Linked to User Account');
        }

        if (user) {
          // Ensure Profile Exists
          let profile = await strapi.db.query('api::profile.profile').findOne({
            where: { user: user.id }
          });

          if (!profile) {
            profile = await strapi.db.query('api::profile.profile').create({
              data: {
                firstName: orderData.buyerFirstName,
                lastName: orderData.buyerLastName,
                email: cleanEmail,
                phone: orderData.buyerPhone,
                companyName: orderData.buyerCompanyName || 'Individual',
                designation: 'Guest', // Placeholder
                passportNo: `TBA-${Math.floor(1000 + Math.random() * 9000)}`, // Placeholder
                country: 'TBA', // Placeholder
                billingAddress: typeof orderData.buyerBillingAddress === 'string' 
                  ? orderData.buyerBillingAddress 
                  : (orderData.buyerBillingAddress?.address || ''),
                user: user.id
              }
            });
            console.log('👤 New Member Profile Created for Ticket Buyer');
          }

          // If new user, send welcome email with credentials
          if (isNewUser) {
            await strapi.service('api::order.notification').sendWelcomeEmail(cleanEmail, tempPassword, 'ticket');
          }
        }

        const { attendees, tierInfo } = orderData.enrollmentData;
        const eventId = orderData.event?.id;
        
        if (attendees && Array.isArray(attendees)) {
          const year = new Date().getFullYear();
          
          for (const attendee of attendees) {
             // Generate Reference Code: CMFEVT-YYYY-XXXXX
             const allAttendees = await strapi.db.query('api::attendee.attendee').findMany({
               where: { referenceCode: { $contains: `CMFEVT-${year}-` } }
             });
             
             let nextNum = 1;
             allAttendees.forEach((a: any) => {
               const parts = a.referenceCode.split('-');
               if (parts.length === 3) {
                 const num = parseInt(parts[2], 10);
                 if (num >= nextNum) nextNum = num + 1;
               }
             });
             
             const refCode = `CMFEVT-${year}-${nextNum.toString().padStart(5, '0')}`;
             
             const eventDocId = orderData.event?.documentId;
             
             let gender = attendee.gender;
             if (!gender && attendee.salutation) {
               if (attendee.salutation === 'Mr') gender = 'Male';
               else if (attendee.salutation === 'Ms' || attendee.salutation === 'Mrs') gender = 'Female';
             }

             const newAttendee = await strapi.documents('api::attendee.attendee').create({
               data: {
                 salutation: attendee.salutation || null,
                 firstName: attendee.firstName,
                 lastName: attendee.lastName,
                 email: attendee.email,
                 phone: attendee.phone,
                 companyName: attendee.companyName || '',
                 passportNo: attendee.passportNo || null,
                 gender: gender || null,
                 referenceCode: refCode,
                 order: orderData.id, // Order is not localized, id is fine
                 event: eventDocId    // Use documentId for localized target
               } as any
             });
             
             console.log(`✅ Ticket Created: ${refCode} for ${attendee.firstName}`);
             
             // Send Ticket Email
             await strapi.service('api::order.notification').sendTicketEmail(newAttendee.id);
          }

          if (orderData.paymentMethod === 'offline') {
            paymentDetails.ticketsSent = true;
            await strapi.db.query('api::order.order').update({
              where: { id: orderData.id },
              data: { paymentDetails }
            });
          }
        }
      }

      return orderData;
    } catch (criticalError: any) {
      console.error('❌ Provisioning Error:', criticalError.message);
      return null;
    }
  }
});
