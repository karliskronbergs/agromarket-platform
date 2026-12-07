// "Rādīt maršrutu" bar under a map: opens turn-by-turn navigation to the
// point in Google Maps or Waze (both work as plain links -- on a phone with
// the app installed they open the app, otherwise the website).
export function DirectionsLinks({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const google = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const waze = `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
  const button =
    "rounded-full border border-line-strong bg-white px-3 py-1.5 text-[13px] font-semibold text-action transition hover:border-action";
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      <span className="mr-auto text-sm font-semibold text-ink">{label}</span>
      <a href={google} target="_blank" rel="noopener noreferrer" className={button}>
        Google Maps
      </a>
      <a href={waze} target="_blank" rel="noopener noreferrer" className={button}>
        Waze
      </a>
    </div>
  );
}
