const crypto = require('crypto');
const nodemailer = require('nodemailer');

async function sendEmailHelper(opts: { to: string; from: string; subject: string; html: string }) {
  // 1. Try strapi.plugin('email').service('email').send
  try {
    const emailService = (strapi as any).plugin?.('email')?.service?.('email');
    if (emailService?.send) {
      await emailService.send(opts);
      return;
    }
  } catch (err: any) {
    console.warn('⚠️ strapi.plugin(email) failed, attempting fallback:', err.message);
  }

  // 2. Try legacy strapi.plugins['email']
  try {
    const legacyService = (strapi as any).plugins?.['email']?.services?.email;
    if (legacyService?.send) {
      await legacyService.send(opts);
      return;
    }
  } catch (err: any) {
    console.warn('⚠️ strapi.plugins.email failed, attempting direct nodemailer:', err.message);
  }

  // 3. Direct nodemailer transport fallback
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.resend.com',
    port: parseInt(process.env.SMTP_PORT || '465'),
    secure: true,
    auth: {
      user: process.env.SMTP_USER || 'resend',
      pass: process.env.SMTP_PASS,
    },
  });
  await transporter.sendMail(opts);
}

export default {
  // 1. Offline Award Application Received Email (to Applicant)
  async sendOfflineAwardApplicationReceivedEmail(params: {
    applicantEmail: string;
    applicantName: string;
    awardName: string;
    refNo: string;
    amount: string | number;
    currency: string;
    tempPassword?: string | null;
  }) {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3003';
      const subject = `[CMF Global] Award Application Received - Action Required: Payment Arrangement (Ref: ${params.refNo})`;

      console.log(`✉️ Sending Offline Award Application Received Email to: ${params.applicantEmail}`);

      const html = `
        <!DOCTYPE html>
        <html>
        <body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f7f8; color: #111;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #eaeaea; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
            <div style="background-color: #111111; padding: 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; letter-spacing: 3px; text-transform: uppercase;">CMF GLOBAL</h1>
              <p style="color: #E63946; margin: 6px 0 0; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Award Application Received</p>
            </div>
            
            <div style="padding: 35px 30px;">
              <h2 style="font-size: 18px; margin: 0 0 15px; color: #111;">Dear ${params.applicantName || 'Applicant'},</h2>
              <p style="font-size: 14px; line-height: 1.6; color: #444; margin: 0 0 20px;">
                Thank you for applying for the <strong>${params.awardName}</strong>. Your award application has been successfully recorded in our system.
              </p>

              <!-- Payment Action Box -->
              <div style="background-color: #fffbeb; border: 1.5px solid #fde68a; border-radius: 12px; padding: 20px; margin: 25px 0;">
                <p style="margin: 0 0 10px; font-size: 14px; font-weight: bold; color: #92400e;">
                  ⏳ Action Required: Offline Payment Arrangement
                </p>
                <p style="margin: 0 0 15px; font-size: 13px; line-height: 1.6; color: #78350f;">
                  You have selected <strong>Offline Payment (Alipay / WeChat Pay)</strong>. Kindly contact our Person-In-Charge (PIC) to complete your payment arrangement so we can proceed with your award approval:
                </p>
                <div style="background: #ffffff; border-radius: 8px; padding: 12px 16px; border: 1px solid #fef3c7; font-size: 13px; color: #451a03; line-height: 1.7;">
                  <div><strong>Rita:</strong> <a href="mailto:514766848@qq.com" style="color: #b45309; text-decoration: none;">514766848@qq.com</a> | +86 18311461741</div>
                  <div><strong>Grace:</strong> <a href="mailto:cmf.internationalmarketing@gmail.com" style="color: #b45309; text-decoration: none;">cmf.internationalmarketing@gmail.com</a> | +6012-9777148</div>
                </div>
                <p style="margin: 12px 0 0; font-size: 12px; color: #92400e;">
                  * Please quote your Order Reference: <strong>${params.refNo}</strong> when contacting the PIC.
                </p>
              </div>

              <!-- Application Summary -->
              <div style="background-color: #f9f9fb; border-radius: 12px; padding: 20px; margin-bottom: 25px;">
                <h3 style="font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px; color: #666; margin: 0 0 12px;">Application Details</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Award Tier:</td>
                    <td style="padding: 6px 0; font-weight: bold; text-align: right;">${params.awardName}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Order Reference:</td>
                    <td style="padding: 6px 0; font-family: monospace; font-weight: bold; color: #E63946; text-align: right;">${params.refNo}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Total Payable:</td>
                    <td style="padding: 6px 0; font-weight: bold; text-align: right;">${params.currency} ${Number(params.amount).toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Payment Method:</td>
                    <td style="padding: 6px 0; font-weight: bold; text-align: right;">Offline (Alipay / WeChat Pay)</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Application Status:</td>
                    <td style="padding: 6px 0; font-weight: bold; color: #b45309; text-align: right;">Pending Payment Arrangement</td>
                  </tr>
                </table>
              </div>

              ${params.tempPassword ? `
                <!-- Temporary Login Credentials -->
                <div style="background-color: #f1f5f9; border-radius: 12px; padding: 20px; margin-bottom: 25px; border: 1px solid #e2e8f0;">
                  <h3 style="font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px; color: #334155; margin: 0 0 10px;">Your Member Dashboard Credentials</h3>
                  <p style="font-size: 13px; color: #475569; margin: 0 0 12px; line-height: 1.5;">
                    A member account has been created for you. You can log in anytime to view your application status and manage your profile:
                  </p>
                  <div style="background: #ffffff; padding: 12px 16px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 13px;">
                    <div><strong>Login Email:</strong> ${params.applicantEmail}</div>
                    <div style="margin-top: 5px;"><strong>Temporary Password:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-weight: bold;">${params.tempPassword}</code></div>
                  </div>
                </div>
              ` : `
                <p style="font-size: 13px; color: #666; margin: 0 0 20px;">
                  You can track your application status anytime by logging into your existing member dashboard.
                </p>
              `}

              <div style="text-align: center; margin: 30px 0 10px;">
                <a href="${frontendUrl}/login" style="display: inline-block; background-color: #111111; color: #ffffff; padding: 14px 30px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; text-transform: uppercase; letter-spacing: 1px;">
                  Access Member Dashboard
                </a>
              </div>
            </div>

            <div style="background-color: #f9f9fb; padding: 20px; text-align: center; font-size: 11px; color: #999; border-top: 1px solid #eeeeee;">
              &copy; 2026 CMF Global Honorary Members System. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `;

      await sendEmailHelper({
        to: params.applicantEmail,
        from: fromEmail,
        subject,
        html,
      });
      console.log(`✅ Offline Award Application Received Email sent to: ${params.applicantEmail}`);
    } catch (err: any) {
      console.error('❌ Failed to send offline award application email:', err.message);
    }
  },

  // 2. Offline Award Payment Confirmed Email (Status: Paid -> Pending Approval)
  async sendOfflineAwardPaymentConfirmedEmail(params: {
    applicantEmail: string;
    applicantName: string;
    awardName: string;
    refNo: string;
    amount: string | number;
    currency: string;
  }) {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3003';
      const subject = `Payment Confirmed: Your CMF Award Application is Under Committee Review - Ref: ${params.refNo}`;

      console.log(`✉️ Sending Award Payment Confirmed Email to: ${params.applicantEmail}`);

      const html = `
        <!DOCTYPE html>
        <html>
        <body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f7f8; color: #111;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #eaeaea; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
            <div style="background-color: #111111; padding: 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; letter-spacing: 3px; text-transform: uppercase;">CMF GLOBAL</h1>
              <p style="color: #10b981; margin: 6px 0 0; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Payment Verified & Confirmed</p>
            </div>
            
            <div style="padding: 35px 30px;">
              <h2 style="font-size: 18px; margin: 0 0 15px; color: #111;">Dear ${params.applicantName || 'Applicant'},</h2>
              
              <div style="background-color: #ecfdf5; border: 1.5px solid #a7f3d0; border-radius: 12px; padding: 20px; margin-bottom: 25px;">
                <p style="margin: 0 0 8px; font-size: 15px; font-weight: bold; color: #065f46;">
                  ✅ Payment Received (${params.currency} ${Number(params.amount).toFixed(2)})
                </p>
                <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #047857;">
                  Your payment for <strong>${params.awardName}</strong> (Ref: <code>${params.refNo}</code>) has been verified and confirmed by the administrator.
                </p>
              </div>

              <div style="background-color: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 12px; padding: 20px; margin-bottom: 25px;">
                <p style="margin: 0 0 8px; font-size: 14px; font-weight: bold; color: #1e40af;">
                  📋 Application Status: Pending Committee Approval
                </p>
                <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #1e3a8a;">
                  Your application has now entered the formal committee evaluation stage. The CMF Awards Committee is reviewing your credentials, production achievements, and uploaded materials.
                </p>
                <p style="margin: 10px 0 0; font-size: 13px; line-height: 1.6; color: #1e3a8a;">
                  You will receive an official decision email once the committee finalizes your application.
                </p>
              </div>

              <div style="text-align: center; margin: 30px 0 10px;">
                <a href="${frontendUrl}/dashboard" style="display: inline-block; background-color: #111111; color: #ffffff; padding: 14px 30px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; text-transform: uppercase; letter-spacing: 1px;">
                  View Status in Dashboard
                </a>
              </div>
            </div>

            <div style="background-color: #f9f9fb; padding: 20px; text-align: center; font-size: 11px; color: #999; border-top: 1px solid #eeeeee;">
              &copy; 2026 CMF Global Honorary Members System. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `;

      await sendEmailHelper({
        to: params.applicantEmail,
        from: fromEmail,
        subject,
        html,
      });
      console.log(`✅ Award Payment Confirmed Email sent to: ${params.applicantEmail}`);
    } catch (err: any) {
      console.error('❌ Failed to send award payment confirmed email:', err.message);
    }
  },

  // 3. Membership / Award Approved Email
  async sendMembershipApprovedEmail(params: {
    applicantEmail: string;
    applicantName: string;
    awardName: string;
    memberId: string;
    validFrom?: string;
    validUntil?: string;
  }) {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3003';
      const subject = `🎉 Congratulations! Your CMF Global Award Application is APPROVED`;

      console.log(`✉️ Sending Award Approved Email to: ${params.applicantEmail}`);

      const html = `
        <!DOCTYPE html>
        <html>
        <body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f7f8; color: #111;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #eaeaea; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
            <div style="background-color: #111111; padding: 35px 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 22px; letter-spacing: 4px; text-transform: uppercase;">CMF GLOBAL</h1>
              <p style="color: #E63946; margin: 8px 0 0; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Official Award Conferment</p>
            </div>
            
            <div style="padding: 35px 30px; text-align: center;">
              <h2 style="font-size: 22px; margin: 0 0 10px; color: #111;">Congratulations, ${params.applicantName}!</h2>
              <p style="font-size: 14px; line-height: 1.6; color: #555; margin: 0 0 25px;">
                We are thrilled to inform you that your application for the <strong>${params.awardName}</strong> has been <strong>formally approved</strong> by the CMF International Awards Committee.
              </p>

              <!-- Digital Pass Card Preview -->
              <div style="background: linear-gradient(135deg, #1e1e24 0%, #2e080b 100%); border-radius: 16px; padding: 30px; color: #ffffff; text-align: left; margin-bottom: 30px; box-shadow: 0 10px 25px rgba(0,0,0,0.15);">
                <div style="font-size: 11px; font-weight: bold; color: #E63946; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 8px;">
                  HONORARY MEMBER PASS
                </div>
                <div style="font-size: 20px; font-weight: 900; margin-bottom: 15px;">
                  ${params.awardName}
                </div>
                <div style="border-top: 1px solid rgba(255,255,255,0.1); padding-top: 15px; display: flex; justify-content: space-between;">
                  <div>
                    <div style="font-size: 10px; color: #aaa; text-transform: uppercase;">Member ID</div>
                    <div style="font-size: 16px; font-weight: bold; font-family: monospace; color: #ffffff;">${params.memberId}</div>
                  </div>
                  ${params.validUntil ? `
                    <div style="text-align: right;">
                      <div style="font-size: 10px; color: #aaa; text-transform: uppercase;">Valid Until</div>
                      <div style="font-size: 13px; font-weight: bold; color: #ffffff;">${params.validUntil}</div>
                    </div>
                  ` : ''}
                </div>
              </div>

              <p style="font-size: 13px; line-height: 1.6; color: #666; margin: 0 0 25px; text-align: left;">
                Your digital membership profile has been activated and your honorary credentials are now published in the official CMF Honorary Members Directory.
              </p>

              <div style="text-align: center; margin: 30px 0 10px;">
                <a href="${frontendUrl}/dashboard" style="display: inline-block; background-color: #E63946; color: #ffffff; padding: 14px 32px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; text-transform: uppercase; letter-spacing: 1px; box-shadow: 0 4px 12px rgba(230,57,70,0.3);">
                  View My Digital Badge
                </a>
              </div>
            </div>

            <div style="background-color: #f9f9fb; padding: 20px; text-align: center; font-size: 11px; color: #999; border-top: 1px solid #eeeeee;">
              &copy; 2026 CMF Global Honorary Members System. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `;

      await sendEmailHelper({
        to: params.applicantEmail,
        from: fromEmail,
        subject,
        html,
      });
      console.log(`✅ Award Approved Email sent to: ${params.applicantEmail}`);
    } catch (err: any) {
      console.error('❌ Failed to send award approved email:', err.message);
    }
  },

  // 4. Membership / Award Rejected Email
  async sendMembershipRejectedEmail(params: {
    applicantEmail: string;
    applicantName: string;
    awardName: string;
    reason?: string;
  }) {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      const subject = `Update Regarding Your CMF Global Award Application`;

      console.log(`✉️ Sending Award Rejected Email to: ${params.applicantEmail}`);

      const html = `
        <!DOCTYPE html>
        <html>
        <body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f7f8; color: #111;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #eaeaea; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
            <div style="background-color: #111111; padding: 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; letter-spacing: 3px; text-transform: uppercase;">CMF GLOBAL</h1>
              <p style="color: #E63946; margin: 6px 0 0; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Application Status Update</p>
            </div>
            
            <div style="padding: 35px 30px;">
              <h2 style="font-size: 18px; margin: 0 0 15px; color: #111;">Dear ${params.applicantName || 'Applicant'},</h2>
              <p style="font-size: 14px; line-height: 1.6; color: #444; margin: 0 0 20px;">
                Thank you for your interest in CMF Global and for submitting your application for <strong>${params.awardName}</strong>.
              </p>
              <p style="font-size: 14px; line-height: 1.6; color: #444; margin: 0 0 20px;">
                Following a review by the committee, we regret to inform you that your application could not be approved at this time${params.reason ? `: <em>${params.reason}</em>` : '.'}
              </p>

              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 25px 0;">
                <p style="margin: 0 0 10px; font-size: 13px; font-weight: bold; color: #334155;">
                  Need clarification or wish to submit supplemental documents?
                </p>
                <p style="margin: 0 0 12px; font-size: 13px; line-height: 1.5; color: #64748b;">
                  Our committee is happy to answer any questions or review updated materials. Please feel free to get in touch with our Person-In-Charge:
                </p>
                <div style="font-size: 13px; color: #334155; line-height: 1.6;">
                  <div><strong>Rita:</strong> <a href="mailto:514766848@qq.com" style="color: #2563eb;">514766848@qq.com</a> | +86 18311461741</div>
                  <div><strong>Grace:</strong> <a href="mailto:cmf.internationalmarketing@gmail.com" style="color: #2563eb;">cmf.internationalmarketing@gmail.com</a> | +6012-9777148</div>
                </div>
              </div>
            </div>

            <div style="background-color: #f9f9fb; padding: 20px; text-align: center; font-size: 11px; color: #999; border-top: 1px solid #eeeeee;">
              &copy; 2026 CMF Global Honorary Members System. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `;

      await sendEmailHelper({
        to: params.applicantEmail,
        from: fromEmail,
        subject,
        html,
      });
      console.log(`✅ Award Rejected Email sent to: ${params.applicantEmail}`);
    } catch (err: any) {
      console.error('❌ Failed to send award rejected email:', err.message);
    }
  },

  // 5. Offline Ticket Purchase Received Email (to Buyer)
  async sendOfflineTicketPurchaseReceivedEmail(params: {
    buyerEmail: string;
    buyerName: string;
    eventTitle: string;
    tierName: string;
    quantity: number;
    refNo: string;
    amount: string | number;
    currency: string;
    tempPassword?: string | null;
  }) {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3003';
      const subject = `[CMF Global] Ticket Purchase Order Received - Action Required: Payment Arrangement (Ref: ${params.refNo})`;

      console.log(`✉️ Sending Offline Ticket Purchase Received Email to: ${params.buyerEmail}`);

      const html = `
        <!DOCTYPE html>
        <html>
        <body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f7f8; color: #111;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #eaeaea; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
            <div style="background-color: #111111; padding: 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; letter-spacing: 3px; text-transform: uppercase;">CMF GLOBAL</h1>
              <p style="color: #E63946; margin: 6px 0 0; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Ticket Purchase Order Received</p>
            </div>
            
            <div style="padding: 35px 30px;">
              <h2 style="font-size: 18px; margin: 0 0 15px; color: #111;">Dear ${params.buyerName || 'Valued Customer'},</h2>
              <p style="font-size: 14px; line-height: 1.6; color: #444; margin: 0 0 20px;">
                Thank you for your purchase order for <strong>${params.eventTitle}</strong>. Your ticket reservation has been recorded in our system.
              </p>

              <!-- Payment Action Box -->
              <div style="background-color: #fffbeb; border: 1.5px solid #fde68a; border-radius: 12px; padding: 20px; margin: 25px 0;">
                <p style="margin: 0 0 10px; font-size: 14px; font-weight: bold; color: #92400e;">
                  ⏳ Action Required: Offline Payment Arrangement
                </p>
                <p style="margin: 0 0 15px; font-size: 13px; line-height: 1.6; color: #78350f;">
                  You have selected <strong>Offline Payment (Alipay / WeChat Pay)</strong>. Kindly contact our Person-In-Charge (PIC) to complete your payment arrangement to confirm your ticket purchase:
                </p>
                <div style="background: #ffffff; border-radius: 8px; padding: 12px 16px; border: 1px solid #fef3c7; font-size: 13px; color: #451a03; line-height: 1.7;">
                  <div><strong>Rita:</strong> <a href="mailto:514766848@qq.com" style="color: #b45309; text-decoration: none;">514766848@qq.com</a> | +86 18311461741</div>
                  <div><strong>Grace:</strong> <a href="mailto:cmf.internationalmarketing@gmail.com" style="color: #b45309; text-decoration: none;">cmf.internationalmarketing@gmail.com</a> | +6012-9777148</div>
                </div>
                <p style="margin: 12px 0 0; font-size: 12px; color: #92400e;">
                  * Please quote your Order Reference: <strong>${params.refNo}</strong> when contacting the PIC.
                </p>
              </div>

              <!-- Ticket Order Summary -->
              <div style="background-color: #f9f9fb; border-radius: 12px; padding: 20px; margin-bottom: 25px;">
                <h3 style="font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px; color: #666; margin: 0 0 12px;">Ticket Order Summary</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Event:</td>
                    <td style="padding: 6px 0; font-weight: bold; text-align: right;">${params.eventTitle}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Tier & Quantity:</td>
                    <td style="padding: 6px 0; font-weight: bold; text-align: right;">${params.tierName} (${params.quantity} ticket${params.quantity > 1 ? 's' : ''})</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Order Reference:</td>
                    <td style="padding: 6px 0; font-family: monospace; font-weight: bold; color: #E63946; text-align: right;">${params.refNo}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Total Payable:</td>
                    <td style="padding: 6px 0; font-weight: bold; text-align: right;">${params.currency} ${Number(params.amount).toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #666;">Payment Method:</td>
                    <td style="padding: 6px 0; font-weight: bold; text-align: right;">Offline (Alipay / WeChat Pay)</td>
                  </tr>
                </table>
              </div>

              <p style="font-size: 13px; line-height: 1.6; color: #444; margin: 0 0 20px;">
                ℹ️ <strong>Note:</strong> Once your payment is verified by the administrator, your official event tickets with unique reference codes and QR passes will be generated and dispatched automatically via email.
              </p>

              ${params.tempPassword ? `
                <!-- Temporary Login Credentials -->
                <div style="background-color: #f1f5f9; border-radius: 12px; padding: 20px; margin-bottom: 25px; border: 1px solid #e2e8f0;">
                  <h3 style="font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px; color: #334155; margin: 0 0 10px;">Your Member Dashboard Credentials</h3>
                  <p style="font-size: 13px; color: #475569; margin: 0 0 12px; line-height: 1.5;">
                    A customer account has been created for you. You can log in anytime to view your orders and download tickets once confirmed:
                  </p>
                  <div style="background: #ffffff; padding: 12px 16px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 13px;">
                    <div><strong>Login Email:</strong> ${params.buyerEmail}</div>
                    <div style="margin-top: 5px;"><strong>Temporary Password:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-weight: bold;">${params.tempPassword}</code></div>
                  </div>
                </div>
              ` : ''}

              <div style="text-align: center; margin: 30px 0 10px;">
                <a href="${frontendUrl}/dashboard/orders" style="display: inline-block; background-color: #111111; color: #ffffff; padding: 14px 30px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; text-transform: uppercase; letter-spacing: 1px;">
                  View My Orders
                </a>
              </div>
            </div>

            <div style="background-color: #f9f9fb; padding: 20px; text-align: center; font-size: 11px; color: #999; border-top: 1px solid #eeeeee;">
              &copy; 2026 CMF Global Event Services. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `;

      await sendEmailHelper({
        to: params.buyerEmail,
        from: fromEmail,
        subject,
        html,
      });
      console.log(`✅ Offline Ticket Purchase Received Email sent to: ${params.buyerEmail}`);
    } catch (err: any) {
      console.error('❌ Failed to send offline ticket purchase email:', err.message);
    }
  },

  // 6. Admin Order Notification (Instant Alert)
  async sendAdminOrderNotification(order: any) {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      const defaultRecipients = ['cmf.internationalmarketing@gmail.com', '514766848@qq.com'];
      let recipients = defaultRecipients;

      try {
        const globalSetting: any = await strapi.db.query('api::global-setting.global-setting').findOne({});
        if (globalSetting?.orderNotificationEmails || globalSetting?.order_notification_emails) {
          const raw = globalSetting.orderNotificationEmails || globalSetting.order_notification_emails;
          const parsed = raw
            .split(/[\s,;\n]+/)
            .map((e: string) => e.trim().toLowerCase())
            .filter((e: string) => e && e.includes('@'));
          if (parsed.length > 0) {
            recipients = parsed;
          }
        }
      } catch (settingsErr: any) {
        console.warn('⚠️ Could not load orderNotificationEmails from global-setting, using defaults:', settingsErr.message);
      }

      const orderType = order.type || 'membership';
      const orderTypeLabel = orderType === 'ticket' ? 'Event Ticket Purchase' : 'Membership / Award Application';
      const isOffline = (order.paymentMethod || order.payment_method) === 'offline';
      const paymentMethodLabel = isOffline ? 'Offline Payment (Alipay/WeChatPay)' : 'Online Payment (HitPay)';

      const buyerFirst = order.buyerFirstName || order.buyer_first_name || '';
      const buyerLast = order.buyerLastName || order.buyer_last_name || '';
      const buyerChinese = order.buyerChineseName || order.buyer_chinese_name || '';
      const customerName = `${buyerFirst} ${buyerLast} ${buyerChinese ? `(${buyerChinese})` : ''}`.trim() || 'Valued Customer';

      const buyerEmail = order.buyerEmail || order.buyer_email || 'N/A';
      const buyerPhone = order.buyerPhone || order.buyer_phone || 'N/A';
      const buyerCompany = order.buyerCompanyName || order.buyer_company_name || 'N/A';
      const refNo = order.refNo || order.ref_no || order.id;
      const amountPaid = order.amountPaid || order.amount_paid || 0;
      const currency = order.currency || 'USD';
      const orderStatus = (order.orderStatus || order.order_status || 'pending').toUpperCase();

      let billing = order.buyerBillingAddress || order.buyer_billing_address;
      if (typeof billing === 'string') {
        try { billing = JSON.parse(billing); } catch (e) {}
      }
      const country = billing?.country || (typeof billing === 'string' ? billing : 'N/A');

      const subject = `[New Order Alert] ${orderTypeLabel} - Ref: ${refNo} (${orderStatus})`;

      console.log(`✉️ Dispatching Admin Order Notification for ${refNo} to:`, recipients);

      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; border: 1px solid #eaeaea; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #1a1a1a; padding: 25px; text-align: center;">
            <h2 style="color: #ffffff; margin: 0; font-size: 20px; letter-spacing: 2px; text-transform: uppercase;">CMF GLOBAL ADMIN ALERT</h2>
            <p style="color: #E63946; margin: 5px 0 0; font-size: 12px; font-weight: bold; text-transform: uppercase;">New Order Received</p>
          </div>
          <div style="padding: 30px;">
            <div style="background-color: ${isOffline ? '#fffbeb' : '#f0fdf4'}; border: 1px solid ${isOffline ? '#fef3c7' : '#bbf7d0'}; border-radius: 8px; padding: 15px; margin-bottom: 25px;">
              <p style="margin: 0; font-size: 14px; font-weight: bold; color: ${isOffline ? '#92400e' : '#166534'};">
                Order Type: ${orderTypeLabel} | Status: <span>${orderStatus}</span>
              </p>
              <p style="margin: 5px 0 0; font-size: 13px; color: ${isOffline ? '#b45309' : '#15803d'};">
                Payment Method: <strong>${paymentMethodLabel}</strong>
              </p>
            </div>

            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
              <tr style="border-bottom: 1px solid #f0f0f0;">
                <td style="padding: 10px 0; color: #666; font-weight: bold; width: 35%;">Order Reference:</td>
                <td style="padding: 10px 0; font-family: monospace; font-size: 14px; font-weight: bold; color: #E63946;">${refNo}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f0f0f0;">
                <td style="padding: 10px 0; color: #666; font-weight: bold;">Amount:</td>
                <td style="padding: 10px 0; font-size: 15px; font-weight: bold; color: #111;">${currency} ${Number(amountPaid).toFixed(2)}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f0f0f0;">
                <td style="padding: 10px 0; color: #666; font-weight: bold;">Customer Name:</td>
                <td style="padding: 10px 0; color: #111; font-weight: bold;">${customerName}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f0f0f0;">
                <td style="padding: 10px 0; color: #666; font-weight: bold;">Email:</td>
                <td style="padding: 10px 0; color: #111;"><a href="mailto:${buyerEmail}">${buyerEmail}</a></td>
              </tr>
              <tr style="border-bottom: 1px solid #f0f0f0;">
                <td style="padding: 10px 0; color: #666; font-weight: bold;">Phone:</td>
                <td style="padding: 10px 0; color: #111;">${buyerPhone}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f0f0f0;">
                <td style="padding: 10px 0; color: #666; font-weight: bold;">Company:</td>
                <td style="padding: 10px 0; color: #111;">${buyerCompany}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f0f0f0;">
                <td style="padding: 10px 0; color: #666; font-weight: bold;">Country:</td>
                <td style="padding: 10px 0; color: #111;">${country}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; color: #666; font-weight: bold;">Order Date:</td>
                <td style="padding: 10px 0; color: #111;">${new Date().toLocaleString('en-US', { timeZone: 'Asia/Kuala_Lumpur' })} (MYT)</td>
              </tr>
            </table>

            <div style="margin-top: 30px; text-align: center;">
              <a href="${process.env.STRAPI_URL || 'http://localhost:1339'}/admin" style="display: inline-block; background-color: #E63946; color: #ffffff; padding: 12px 25px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 13px;">View in Strapi Admin</a>
            </div>
          </div>
          <div style="background-color: #f9f9f9; padding: 15px; text-align: center; font-size: 11px; color: #999; border-top: 1px solid #eee;">
            Automated notification from CMF Global Platform System
          </div>
        </div>
      `;

      for (const recipient of recipients) {
        try {
          await sendEmailHelper({
            to: recipient,
            from: fromEmail,
            subject,
            html,
          });
          console.log(`✉️ Admin order notification successfully sent to: ${recipient}`);
        } catch (mErr: any) {
          console.error(`❌ Failed to send admin order notification to ${recipient}:`, mErr.message);
        }
      }
    } catch (err: any) {
      console.error('❌ ADMIN ORDER NOTIFICATION ERROR:', err.message);
    }
  },

  // 7. Legacy Ticket Email (Attendee Entry Pass)
  async sendTicketEmail(attendeeId: any) {
    try {
      const attendee: any = await strapi.db.query('api::attendee.attendee').findOne({
        where: { id: attendeeId },
        populate: ['event', 'order']
      });

      if (!attendee) return;

      const event = attendee.event;
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';

      const dateStr = new Date(event.startDateTime).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
      });
      const timeStr = new Date(event.startDateTime).toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit'
      });

      const subject = `🎟️ Your Official Ticket: ${event.title}`;

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;700;900&display=swap" rel="stylesheet">
        </head>
        <body style="margin: 0; padding: 0; background-color: #f4f4f4; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
          <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-top: 50px; margin-bottom: 50px;">
            <tr>
              <td align="center">
                <div style="max-width: 600px; background-color: #ffffff; border-radius: 40px; overflow: hidden; box-shadow: 0 20px 40px rgba(0,0,0,0.1);">
                  
                  <div style="background-color: #1a1a1a; padding: 40px 0; text-align: center;">
                    <h1 style="color: #ffffff; margin: 0; font-size: 24px; letter-spacing: 5px; font-weight: 900; text-transform: uppercase;">CMF GLOBAL</h1>
                    <p style="color: #E63946; margin: 5px 0 0; font-size: 10px; font-weight: bold; letter-spacing: 3px; text-transform: uppercase;">Official Event Invitation</p>
                  </div>

                  <div style="padding: 50px 40px; text-align: center;">
                    <div style="margin-bottom: 40px;">
                      <p style="margin: 0; font-size: 11px; font-weight: 900; color: #999; text-transform: uppercase; letter-spacing: 2px;">Your Ticket Reference</p>
                      <h2 style="margin: 10px 0 0; font-size: 36px; font-weight: 900; color: #1a1a1a; letter-spacing: 1px; font-family: 'Montserrat', sans-serif;">${attendee.referenceCode}</h2>
                    </div>

                    <div style="background-color: #fdf2f2; border: 2px solid #fee2e2; border-radius: 30px; padding: 40px 20px; margin-bottom: 40px;">
                      <h3 style="margin: 0; font-size: 24px; font-weight: 900; color: #1a1a1a; line-height: 1.2;">${event.title}</h3>
                      <div style="margin-top: 25px; display: inline-block; padding: 15px 30px; background: #E63946; border-radius: 15px; color: #ffffff; font-weight: bold; font-size: 14px; line-height: 1.6;">
                        <div style="font-size: 16px; margin-bottom: 8px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px;">${event.location}</div>
                        ${dateStr} @ ${timeStr}
                      </div>
                    </div>

                    <div style="text-align: left; padding: 0 10px;">
                      <div style="margin-bottom: 25px;">
                        <p style="margin: 0; font-size: 11px; font-weight: 900; color: #999; text-transform: uppercase; letter-spacing: 1px;">Attendee Name</p>
                        <p style="margin: 5px 0 0; font-size: 18px; font-weight: 700; color: #1a1a1a;">${attendee.firstName} ${attendee.lastName}</p>
                      </div>
                      ${attendee.passportNo ? `
                        <div style="margin-bottom: 25px;">
                          <p style="margin: 0; font-size: 11px; font-weight: 900; color: #999; text-transform: uppercase; letter-spacing: 1px;">Passport / ID Number</p>
                          <p style="margin: 5px 0 0; font-size: 16px; font-weight: 700; color: #1a1a1a; font-family: monospace;">${attendee.passportNo}</p>
                        </div>
                      ` : ''}
                      <div>
                        <p style="margin: 0; font-size: 11px; font-weight: 900; color: #999; text-transform: uppercase; letter-spacing: 1px;">Company</p>
                        <p style="margin: 5px 0 0; font-size: 18px; font-weight: 700; color: #1a1a1a;">${attendee.companyName || 'N/A'}</p>
                      </div>
                    </div>
                  </div>

                  <div style="background-color: #f9f9f9; padding: 30px; text-align: center; border-top: 1px solid #eeeeee;">
                    <p style="margin: 0; font-size: 12px; color: #999; line-height: 1.5;">
                      Please present this digital ticket or provide your reference number at the registration counter for entry.
                    </p>
                    <p style="margin: 15px 0 0; font-size: 10px; color: #cccccc; text-transform: uppercase; font-weight: bold;">
                      &copy; 2026 CMF GLOBAL EVENT SERVICES
                    </p>
                  </div>

                </div>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `;

      await sendEmailHelper({
        to: attendee.email,
        from: fromEmail,
        subject,
        html,
      });
      console.log(`✅ Ticket Email sent to ${attendee.email}`);
    } catch (err: any) {
      console.error('❌ TICKET EMAIL ERROR:', err.message);
    }
  },

  // 8. Legacy Welcome Email (kept for compatibility)
  async sendWelcomeEmail(email: string, tempPassword: string, type = 'membership') {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      const isTicket = type === 'ticket';
      const subject = isTicket 
        ? `Welcome to CMF Global - Your Account Details`
        : `CMF Global - Membership Application Received`;
      
      console.log(`✉️ Sending Welcome (${type}) to: ${email} from ${fromEmail}`);

      const html = `
        <h1>${isTicket ? 'Welcome to CMF Global!' : 'Application Received!'}</h1>
        <p>${isTicket 
          ? 'Thank you for your purchase. We have created a member account for you to manage your tickets and profile.' 
          : 'Thank you for applying for a CMF Global membership. Your application is currently <strong>pending approval</strong>.'
        }</p>
        <p>${isTicket 
          ? 'You can access your dashboard using the temporary credentials below:' 
          : 'Our team will review your details shortly. In the meantime, you can access your dashboard using the temporary credentials below:'
        }</p>
        <div style="background: #f4f4f4; padding: 20px; border-radius: 10px; margin: 20px 0;">
          <p><strong>Login Email:</strong> ${email}</p>
          <p><strong>Temporary Password:</strong> ${tempPassword}</p>
        </div>
        ${isTicket ? '' : '<p>You will receive another email once your membership has been approved and activated.</p>'}
        <div style="margin-top: 30px;">
          <a href="${process.env.FRONTEND_URL || 'http://localhost:3003'}" style="background: #1a1a1a; color: white; padding: 15px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">Go to Dashboard</a>
        </div>
      `;

      await sendEmailHelper({
        to: email,
        from: fromEmail,
        subject,
        html,
      });
      console.log(`✅ Welcome Email (${type}) SUCCESS`);
    } catch (err: any) {
      console.error('❌ EMAIL ERROR:', err.message);
    }
  },

  // 9. Legacy Activation Email (kept for compatibility)
  async sendActivationEmail(email: string, memberName: string) {
    try {
      const fromEmail = process.env.SMTP_FROM || 'no-reply@creativatestudio.cloud';
      await sendEmailHelper({
        to: email,
        from: fromEmail,
        subject: `Congratulations! Your CMF Global Membership is ACTIVE`,
        html: `
          <h1>Welcome to the Club, ${memberName}!</h1>
          <p>We are excited to inform you that your membership application has been <strong>approved and activated</strong>.</p>
          <p>Your membership validity has started counting from today.</p>
          <p>You can now log in to your dashboard to view your digital membership card and access exclusive member features.</p>
          <div style="margin-top: 30px;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3003'}" style="background: #1a1a1a; color: white; padding: 15px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">Access My Dashboard</a>
          </div>
        `,
      });
      console.log('✅ Activation Email SUCCESS');
    } catch (err: any) {
      console.error('❌ ACTIVATION EMAIL ERROR:', err.message);
    }
  }
};
