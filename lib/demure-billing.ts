export const DEMURE_BILLING_URL = "https://billing.demuregram.com";

export type BillingInterval = "monthly" | "yearly";
export type PaymentGateway = "whop" | "paypal";

export interface MediaEntitlement {
  email: string | null;
  planSlug: string;
  planName: string;
  tier: string;
  adsEnabled: boolean;
  adminLifetime: boolean;
  limits: { burstPerMin: number; monthlyQuota: number; quotaUnit: string };
}

export async function checkMediaQuota(params: {
  email?: string;
  metric: "flux2_image" | "wan22_video" | "api";
  cost?: number;
}): Promise<{ allowed: boolean; status: number; message?: string; upgradeUrl?: string }> {
  try {
    const res = await fetch(`${DEMURE_BILLING_URL}/api/ratelimit/check`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: params.email,
        app: "media-studio",
        metric: params.metric,
        cost: params.cost ?? 1,
        enforceMonthlyQuota: true,
      }),
    });
    if (res.status === 429 || res.status === 402) {
      const data = (await res.json().catch(() => ({}))) as { message?: string; upgradeUrl?: string };
      return {
        allowed: false,
        status: res.status,
        message: data.message || "Media generation limit reached.",
        upgradeUrl: data.upgradeUrl || "https://billing.demuregram.com/pricing?app=media-studio",
      };
    }
  } catch {
    // Fail open on transient network timeout
  }
  return { allowed: true, status: 200 };
}

export async function startMediaCheckout(params: {
  gateway: PaymentGateway;
  planSlug: string;
  interval: BillingInterval;
  email?: string;
}): Promise<{ ok?: boolean; checkoutUrl?: string; error?: string }> {
  const res = await fetch(`${DEMURE_BILLING_URL}/api/checkout/${params.gateway}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...params,
      returnUrl: "https://billing.demuregram.com/pricing?app=media-studio&billing=success",
    }),
  });
  return (await res.json().catch(() => ({}))) as { ok?: boolean; checkoutUrl?: string; error?: string };
}
