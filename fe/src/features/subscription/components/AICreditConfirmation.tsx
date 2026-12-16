import { useAuthStore } from "@/stores/authStore";
import { useAICreditSettlement } from "@/shared/hooks/useAICreditSettlement";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { subscriptionService } from "@/services/subscriptionService";
import { aiConsentStore } from "@/shared/lib/aiCredits";
import { FEATURES } from "@/shared/lib/features";
import { usePaywallViewed } from "@/features/subscription/usePaywallViewed";
import { PricingModal } from "./PricingModal";
import { Button } from "@/shared/ui/Button";
import { Dialog, DialogContent, DialogTitle, DialogFooter } from "@/shared/ui/Dialog";

export function AICreditConfirmation({ originKey }: { readonly originKey?: string }) {
  useAICreditSettlement();
  useLayoutEffect(() => () => { aiConsentStore.getSnapshot()?.finish(false); }, [originKey]);
  return <CreditDialog key={originKey} />;
}

function CreditDialog() {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [pricingOpen, setPricingOpen] = useState(false);
  const pending = useSyncExternalStore(aiConsentStore.subscribe, aiConsentStore.getSnapshot);
  const balance = useQuery({
    queryKey: ["subscription", userId], queryFn: ({ signal }) => subscriptionService.getSubscription({ signal }),
    enabled: !!pending && isAuthenticated && !!userId, staleTime: 0, retry: false,
  });
  const cost = pending && balance.data?.credit_costs?.[pending.operation];
  const remaining = balance.data?.credits?.remaining;
  const valid = typeof cost === "number" && Number.isSafeInteger(cost) && cost > 0 && typeof remaining === "number" && Number.isSafeInteger(remaining) && remaining >= 0;
  const resource = pending?.operation === "tailor" ? "tailoring" : "ai";
  const showUpgrade = FEATURES.PAYMENTS && balance.data?.plan === "free" && valid && remaining < cost;
  usePaywallViewed(resource, showUpgrade);
  // "You've used your free AI credits" is only true at zero; a partial balance keeps the neutral title.
  const paywallTitle = showUpgrade && (resource === "tailoring" || remaining === 0);

  // Declining consent clears pending before the plan picker opens.
  if (pricingOpen) {
    return createPortal(
      <div className="relative z-[100]">
        <PricingModal open onOpenChange={setPricingOpen} />
      </div>, document.body,
    );
  }
  if (!pending) return null;
  const known = valid && !balance.isFetching && !balance.isError;
  const enough = known && remaining >= cost;
  return createPortal(
    <div className="relative z-[100]">
      <Dialog open onOpenChange={() => pending.finish(false)}>
        <DialogContent onClose={() => pending.finish(false)}>
          <DialogTitle>{t(paywallTitle ? `paywall.${resource}.title` : "credits.confirmTitle")}</DialogTitle>
          <div className="my-5 space-y-3 text-sm">
            <p className="font-medium">{t(`credits.operations.${pending.operation}`)}</p>
            {known ? <p>{t("credits.cost", { cost, remaining })}</p> : <p role="status">{t(balance.isFetching ? "common.loading" : "credits.balanceUnavailable")}</p>}
            {known && !enough && <p role="alert" className="text-destructive">{t("credits.exhausted")}</p>}
            <p>{t("credits.chargePolicy")}</p>
            <p className="text-muted-foreground">{t("credits.allowance")}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => pending.finish(false)}>{t("common.cancel")}</Button>
            {showUpgrade ? (
              <Button onClick={() => {
                pending.finish(false);
                setPricingOpen(true);
              }}>
                {t("paywall.cta.getPro", { price: t("settings.subscription.pricing.proPrice") })}
              </Button>
            ) : (
              <Button disabled={!enough} onClick={() => pending.finish(true)}>{t("credits.confirm", { cost })}</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>, document.body,
  );
}
