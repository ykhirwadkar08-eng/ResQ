import { TileLayer } from 'react-leaflet';
import { DARK_TILE_ATTRIBUTION, DARK_TILE_URL } from '../utils/mapHelpers';

/** Shared OpenStreetMap tile layer styled via .leaflet-tile-pane for dark command UI. */
export default function DarkTileLayer() {
  return (
    <TileLayer
      key={DARK_TILE_URL}
      attribution={DARK_TILE_ATTRIBUTION}
      url={DARK_TILE_URL}
    />
  );
}
