"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "motion/react";
import { IconTrash } from "@/components/icons";
import { springDefault, fadeTransition, usePrefersReducedMotion, useMediaQuery } from "@/lib/motion";
import { deleteProfile } from "./actions";

export function DeleteProfileButton({ locale }: { locale: string }) {
  const t = useTranslations("Profile");
  const [open, setOpen] = useState(false);
  const boundDelete = deleteProfile.bind(null, locale);
  const reducedMotion = usePrefersReducedMotion();
  const isWide = useMediaQuery("(min-width: 640px)");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-fit items-center gap-1.5 rounded-full border border-red-300 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
      >
        <IconTrash className="h-4 w-4" />
        {t("deleteProfile")}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 z-[3000] bg-[rgba(20,26,32,.4)]"
              onClick={() => setOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fadeTransition}
            />
            <div className="pointer-events-none fixed inset-0 z-[3001] flex items-end justify-center sm:items-center sm:p-4">
              <motion.div
                initial={reducedMotion ? { opacity: 0 } : isWide ? { opacity: 0, scale: 0.92 } : { opacity: 0, y: "100%" }}
                animate={reducedMotion ? { opacity: 1 } : isWide ? { opacity: 1, scale: 1 } : { opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : isWide ? { opacity: 0, scale: 0.92 } : { opacity: 0, y: "100%" }}
                transition={reducedMotion ? fadeTransition : springDefault}
                className="pointer-events-auto flex w-full flex-col gap-3 rounded-t-[22px] bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] shadow-[0_-8px_30px_rgba(20,26,32,0.18)] sm:w-[380px] sm:rounded-[18px] sm:p-6 sm:pb-6 sm:shadow-[0_20px_50px_rgba(29,35,41,0.25)]"
              >
                <div className="text-base font-semibold text-[#1d2329]">{t("deleteProfile")}</div>
                <p className="m-0 text-sm leading-[1.5] text-[#5d6670]">{t("deleteProfileWarning")}</p>
                <form action={boundDelete}>
                  <button
                    type="submit"
                    className="w-full rounded-[12px] bg-red-600 py-3.5 text-[15px] font-semibold text-white hover:bg-red-700"
                  >
                    {t("deleteProfileConfirm")}
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full rounded-[12px] py-3.5 text-[15px] font-medium text-[#5d6670]"
                >
                  {t("cancel")}
                </button>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
