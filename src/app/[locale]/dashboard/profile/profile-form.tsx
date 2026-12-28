"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CategoryRow } from "@/lib/categories";
import { CategoryFieldTree } from "@/components/category-field-tree";
import type { AttributeInfo } from "@/components/attribute-badges";
import { MiniMap } from "@/components/mini-map";
import { Spinner } from "@/components/spinner";
import { saveProfile, type ProfileState } from "./actions";
import { ProfileMediaEditor } from "./media-editor";
import { AddressAutocomplete } from "./address-autocomplete";
import { LOCATION_MODES, type LocationMode } from "@/lib/location-privacy";

type Category = CategoryRow;
type Attribute = AttributeInfo & { id: string };

const inputClass =
  "rounded-md border border-transparent bg-canvas px-3.5 py-3 text-base sm:text-[15px] text-ink outline-none transition focus:border-action focus:bg-white focus:shadow-[0_0_0_4px_rgba(59,81,102,0.12)]";

export function ProfileForm({
  locale,
  categories,
  selectedCategoryIds,
  attributes,
  selectedAttributeIds,
  initial,
  lat,
  lng,
  locationMode: initialLocationMode = "exact",
  locationModeSupported = true,
}: {
  locale: string;
  categories: Category[];
  selectedCategoryIds: string[];
  attributes: Attribute[];
  selectedAttributeIds: string[];
  lat: number | null;
  lng: number | null;
  locationMode?: LocationMode;
  locationModeSupported?: boolean;
  initial?: {
    businessName: string;
    description: string;
    phone: string;
    contactEmail: string;
    website: string;
    address: string;
    country: string;
    avatarUrl: string;
    coverUrl: string;
  };
}) {
  const t = useTranslations("Profile");
  const td = useTranslations("Dashboard");
  const boundSave = saveProfile.bind(null, locale);
  const [state, formAction, isPending] = useActionState<ProfileState, FormData>(boundSave, {
    error: null,
  });
  const [businessName, setBusinessName] = useState(initial?.businessName ?? "");
  const [locationMode, setLocationMode] = useState<LocationMode>(initialLocationMode);
  // The preview shows what's saved; a changed choice applies on save.
  const savedMode = initialLocationMode;

  return (
    <form action={formAction} encType="multipart/form-data" className="flex flex-col gap-5">
      <div className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-4 sm:p-6">
        <ProfileMediaEditor
          businessName={businessName}
          namePlaceholder={t("businessName")}
          initialAvatarUrl={initial?.avatarUrl}
          initialCoverUrl={initial?.coverUrl}
          changeCoverLabel={t("changeCover")}
          changeAvatarLabel={t("changeAvatar")}
          cropLabels={{
            title: t("cropTitle"),
            hint: t("cropHint"),
            zoom: t("cropZoom"),
            save: t("cropSave"),
            cancel: t("cropCancel"),
          }}
        />

        <Field label={t("businessName")}>
          <input
            name="businessName"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            required
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("address")} hint={t("addressHint")}>
            <AddressAutocomplete id="address" name="address" defaultValue={initial?.address} className={inputClass} />
          </Field>
          <Field label={t("country")}>
            <select name="country" defaultValue={initial?.country ?? "LV"} className={inputClass}>
              <option value="LV">{t("countryNames.LV")}</option>
              <option value="LT">{t("countryNames.LT")}</option>
              <option value="EE">{t("countryNames.EE")}</option>
            </select>
          </Field>
          <Field label={t("phone")}>
            <input name="phone" defaultValue={initial?.phone} className={inputClass} />
          </Field>
          <Field label={t("contactEmail")}>
            <input name="contactEmail" type="email" defaultValue={initial?.contactEmail} className={inputClass} />
          </Field>
          <Field label={t("website")}>
            <input name="website" defaultValue={initial?.website} className={inputClass} />
          </Field>
        </div>

        <Field label={t("description")}>
          <textarea name="description" defaultValue={initial?.description} rows={4} className={inputClass} />
        </Field>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-ink">{t("categories")}</span>
          <CategoryFieldTree
            categories={categories}
            locale={locale}
            name="categoryIds"
            type="checkbox"
            isSelected={(id) => selectedCategoryIds.includes(id)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-ink">{t("attributes")}</span>
          <div className="flex flex-wrap gap-2">
            {attributes.map((a) => (
              <label
                key={a.id}
                className="group inline-flex cursor-pointer items-center gap-1 rounded-full border border-line-strong bg-white px-3 py-[7px] text-[13px] font-medium text-ink transition has-checked:border-action has-checked:bg-action-soft has-checked:text-action-ink"
              >
                <input
                  type="checkbox"
                  name="attributeIds"
                  value={a.id}
                  defaultChecked={selectedAttributeIds.includes(a.id)}
                  className="peer sr-only"
                />
                <span className="peer-checked:hidden">+</span>
                <span className="hidden peer-checked:inline">✓</span>
                {locale === "lv" ? a.name_lv : a.name_en}
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-ink">{td("profileMapTitle")}</span>
          {locationModeSupported && (
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="sr-only">{t("locationModeTitle")}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {LOCATION_MODES.map((mode) => (
                  <label
                    key={mode}
                    className="flex cursor-pointer flex-col gap-0.5 rounded-xl border border-line-strong bg-white px-3.5 py-3 transition has-checked:border-action has-checked:bg-action-soft has-focus-visible:outline-2 has-focus-visible:outline-action"
                  >
                    <span className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                      <input
                        type="radio"
                        name="locationMode"
                        value={mode}
                        checked={locationMode === mode}
                        onChange={() => setLocationMode(mode)}
                        className="h-4 w-4 accent-[var(--color-action)]"
                      />
                      {t(`locationMode_${mode}`)}
                    </span>
                    <span className="pl-6 text-[12.5px] leading-[1.45] text-muted">{t(`locationModeHint_${mode}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {savedMode === "hidden" ? (
            <div className="flex h-[120px] items-center justify-center rounded-xl bg-subtle px-4 text-center text-[13px] text-muted">
              {t("locationHiddenPreview")}
            </div>
          ) : lat != null && lng != null ? (
            <div className="h-[180px] overflow-hidden rounded-xl border border-line bg-map-bg">
              <MiniMap lat={lat} lng={lng} approximate={savedMode === "approx"} />
            </div>
          ) : (
            <div className="flex h-[180px] items-center justify-center rounded-xl bg-subtle px-4 text-center text-[13px] text-muted">
              {td("profileMapHint")}
            </div>
          )}
          <span className="text-xs text-muted">{td("profileMapHint")}</span>
        </div>
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <div className="flex flex-wrap justify-end gap-2.5">
        <Link
          href="/dashboard"
          className="rounded-md border border-line-strong bg-white px-[18px] py-3 text-[15px] font-medium text-ink transition hover:border-action"
        >
          {td("profileCancel")}
        </Link>
        <button
          type="submit"
          disabled={isPending}
          className="flex items-center justify-center gap-2 rounded-md bg-action px-[22px] py-3 text-[15px] font-semibold text-white transition hover:bg-action-hover disabled:opacity-60"
        >
          {isPending && <Spinner className="h-4 w-4" />}
          {t("save")}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}
