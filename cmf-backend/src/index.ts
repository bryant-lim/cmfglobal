export default {
  register({ strapi }) {
    const userCT = strapi.contentType('plugin::users-permissions.user');
    if (userCT) {
      userCT.attributes.mustChangePassword = {
        type: 'boolean',
        default: false,
      };
    }
  },

  async bootstrap({ strapi }) {
    // 🔐 PERMISSION SYNC: Ensure Authenticated & Public roles have correct permissions
    try {
      const actions = [
        'plugin::upload.content-api.upload',
        'plugin::upload.content-api.destroy',
        'api::profile.profile.me',
        'api::profile.profile.updateMe',
        'api::profile.profile.directory',
        'api::profile.profile.registerPublicMember',
        'api::profile.profile.testLogin',
        'api::profile.profile.pendingApprovals',
        'api::profile.profile.adminProfiles',
        'api::profile.profile.approveMemberships',
        'api::profile.profile.rejectMemberships',
        'api::global-setting.global-setting.find',
        'api::order.order.myOrders',
        'api::order.order.downloadInvoice',
        'api::order.order.clearPasswordFlag'
      ];
      
      const roleTypes = ['authenticated', 'public'];
      for (const type of roleTypes) {
        const role = await strapi.db.query('plugin::users-permissions.role').findOne({
          where: { type }
        });
        
        if (role) {
          for (const action of actions) {
            const existing = await strapi.db.query('plugin::users-permissions.permission').findOne({
              where: { role: role.id, action }
            });
            if (!existing) {
              await strapi.db.query('plugin::users-permissions.permission').create({
                data: { role: role.id, action }
              });
              console.log(`🔐 [${type.toUpperCase()}] Granted ${action}`);
            }
          }
        }
      }
    } catch (err: any) {
      console.log('⚠️ Permission Sync Error:', err.message);
    }

    // 📦 Document Middleware: Auto-provision when orderStatus is updated to paid (e.g. from Strapi Admin panel)
    const activeProvisioning = new Set<string | number>();
    strapi.documents.use(async (context, next) => {
      const result: any = await next();
      if (context.uid === 'api::order.order' && (context.action === 'update' || context.action === 'publish')) {
        const orderStatus = result?.orderStatus || (context.params as any)?.data?.orderStatus;
        const orderId = result?.id;
        if (orderStatus === 'paid' && orderId && !activeProvisioning.has(orderId)) {
          activeProvisioning.add(orderId);
          setImmediate(async () => {
            try {
              const provisioningService: any = strapi.service('api::order.provisioning');
              if (provisioningService?.provisionOrder) {
                await provisioningService.provisionOrder(orderId);
              }
            } catch (err: any) {
              console.error(`Failed to provision order ${orderId} in document middleware:`, err.message);
            } finally {
              activeProvisioning.delete(orderId);
            }
          });
        }
      }
      return result;
    });

    console.log('🚀 [BOOTSTRAP] CMF Global Services: READY');
  },
};
