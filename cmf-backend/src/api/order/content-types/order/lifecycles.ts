const crypto = require('crypto');

const activeProvisioningOrders = new Set<number>();

function generateReceiptUrl(documentId: string): string {
  const strapiUrl = process.env.STRAPI_URL || 'http://localhost:1339';
  const appSecret = process.env.APP_KEYS ? process.env.APP_KEYS.split(',')[0] : 'cmf-secret';
  const signature = crypto.createHmac('sha256', appSecret).update(documentId).digest('hex');
  return `${strapiUrl}/api/orders/${documentId}/invoice?s=${signature}`;
}

export default {
  async beforeUpdate(event: any) {
    const { params } = event;
    const docId = params?.documentId || params?.where?.documentId;
    // Set receiptUrl directly in the update payload so it saves in the exact same DB operation
    if (params?.data && params.data.orderStatus === 'paid' && docId && !params.data.receiptUrl) {
      params.data.receiptUrl = generateReceiptUrl(docId);
    }
  },

  async afterCreate(event: any) {
    const { result } = event;
    if (result.orderStatus === 'paid' && !result.receiptUrl && result.documentId) {
      try {
        await strapi.db.query('api::order.order').update({
          where: { id: result.id },
          data: { receiptUrl: generateReceiptUrl(result.documentId) }
        });
      } catch (e: any) {
        console.error('Failed to set receiptUrl in afterCreate:', e.message);
      }
    }

    try {
      const notificationService: any = strapi.service('api::order.notification');
      if (notificationService?.sendAdminOrderNotification) {
        await notificationService.sendAdminOrderNotification(result);
      }
    } catch (e: any) {
      console.error('Failed to trigger admin order notification in afterCreate:', e.message);
    }
  },

  async afterUpdate(event: any) {
    const { result } = event;

    // Set receiptUrl via direct SQL query if not already set (without re-triggering document lifecycles)
    if (result.orderStatus === 'paid' && !result.receiptUrl && result.documentId) {
      try {
        await strapi.db.query('api::order.order').update({
          where: { id: result.id },
          data: { receiptUrl: generateReceiptUrl(result.documentId) }
        });
      } catch (e: any) {
        console.error('Failed to direct-update receiptUrl in afterUpdate:', e.message);
      }
    }

    // If order is paid, execute provisioning asynchronously in the background so the admin UI saves instantly
    if (result.orderStatus === 'paid') {
      const orderId = result.id;
      if (activeProvisioningOrders.has(orderId)) {
        console.log(`⚠️ Order ${orderId} is already being provisioned. Skipping concurrent run.`);
        return;
      }

      activeProvisioningOrders.add(orderId);
      setImmediate(async () => {
        try {
          const provisioningService: any = strapi.service('api::order.provisioning');
          if (provisioningService?.provisionOrder) {
            await provisioningService.provisionOrder(orderId);
          }
        } catch (pErr: any) {
          console.error(`Failed to provision order ${orderId} in background:`, pErr.message);
        } finally {
          activeProvisioningOrders.delete(orderId);
        }
      });
    }
  },
};
