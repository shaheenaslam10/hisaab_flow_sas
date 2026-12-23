import { apiSuccess, handleApiError } from "@/lib/api";
import {
  getPlanConfigsMap,
  getPlatformBillingConfig,
} from "@/lib/billing";

export async function GET() {
  try {
    const [config, planMap] = await Promise.all([
      getPlatformBillingConfig(),
      getPlanConfigsMap(),
    ]);

    const plans = (["FREE", "PRO", "ENTERPRISE"] as const)
      .map((code) => planMap[code])
      .filter((p) => p.isActive);

    return apiSuccess({
      monetizationMode: config.monetizationMode,
      trialDays: config.trialDays,
      graceDays: config.graceDays,
      plans,
      paymentInstructions: {
        jazzcashTitle: config.jazzcashTitle,
        jazzcashNumber: config.jazzcashNumber,
        easypaisaTitle: config.easypaisaTitle,
        easypaisaNumber: config.easypaisaNumber,
        bankName: config.bankName,
        bankTitle: config.bankTitle,
        bankIban: config.bankIban,
        supportWhatsapp: config.supportWhatsapp,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
