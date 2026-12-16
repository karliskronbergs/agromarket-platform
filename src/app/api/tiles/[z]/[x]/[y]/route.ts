import { NextRequest, NextResponse } from "next/server";

// Retired tile proxy. Maps now load tiles straight from OpenStreetMap
// (src/lib/map-tiles.ts); streaming every tile through here was the
// biggest CPU cost on Vercel. This only answers browsers still running the
// old map code: a cheap redirect to the same tile at OSM, cached by the CDN
// so each tile URL runs this at most once.

function parseTileParam(value: string, stripExt: boolean): number | null {
  const raw = stripExt ? value.replace(/\.png$/, "") : value;
  if (!/^\d+$/.test(raw)) return null;
  return Number(raw);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ z: string; x: string; y: string }> },
) {
  const { z, x, y } = await params;
  const zoom = parseTileParam(z, false);
  const xCoord = parseTileParam(x, false);
  const yCoord = parseTileParam(y, true);
  if (
    zoom === null ||
    xCoord === null ||
    yCoord === null ||
    zoom < 0 ||
    zoom > 19 ||
    xCoord >= 2 ** zoom ||
    yCoord >= 2 ** zoom
  ) {
    return NextResponse.json({ error: "Invalid tile coordinates" }, { status: 400 });
  }
  return new NextResponse(null, {
    status: 308,
    headers: {
      Location: `https://tile.openstreetmap.org/${zoom}/${xCoord}/${yCoord}.png`,
      "Cache-Control": "public, max-age=604800, s-maxage=2592000",
    },
  });
}
