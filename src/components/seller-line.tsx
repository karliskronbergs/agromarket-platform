import { ProAvatar, ProPill, VerifiedPill } from "@/components/pro-avatar";

// "Who sells this" on a listing card: small logo, name, then one badge
// (PRO, or verified for non-Pro). Same line on single and group cards.
export function SellerLine({
  name,
  avatar,
  pro,
  verified,
  className = "",
}: {
  name: string;
  avatar: string | null;
  pro?: boolean;
  verified?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 items-center gap-2 text-[13px] text-ink ${className}`}>
      {avatar && (
        <ProAvatar
          src={avatar}
          alt=""
          fallback={null}
          sizes="24px"
          pro={false}
          className="h-6 w-6"
          faceClassName="border border-line"
        />
      )}
      <span className="truncate">{name}</span>
      {pro ? <ProPill /> : verified && <VerifiedPill />}
    </div>
  );
}
