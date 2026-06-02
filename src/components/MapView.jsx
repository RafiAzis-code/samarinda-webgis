
import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { Layers, Maximize2, Home, ChevronDown } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-control-geocoder/dist/Control.Geocoder.css";
import "leaflet-control-geocoder";
import "leaflet-minimap/dist/Control.MiniMap.min.css";
import "leaflet-minimap";
import * as turf from "@turf/turf";

const LANDUSE_COLORS = {
  "Permukiman dan Tempat Kegiatan": "#22c55e",
  "Tanah Kosong/Gundul": "#eab308",
  Rumput: "#84cc16",
  "Semak Belukar": "#65a30d",
  "Tegalan/Ladang": "#facc15",
  "Tanaman Campuran": "#a3e635",
  "Perkebunan/Kebun": "#d97706",
  Sawah: "#fde047",
};

const getLanduseColor = (remark) => {
  return LANDUSE_COLORS[remark] || "#9ca3af";
};

const COLOR_MAP = {
  4: "#00c853",
  3: "#69f0ae",
  2: "#ffab00",
  1: "#ff1744",
};

const getColor = (kelas) => COLOR_MAP[kelas] ?? "#999";

const isValidPointCoord = (geometry) => {
  if (!geometry || geometry.type !== "Point") return false;

  const lng = Number(geometry.coordinates?.[0]);
  const lat = Number(geometry.coordinates?.[1]);

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
};

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const distanceScore = (distance) => {
  if (distance <= 0.5) return 100;
  if (distance <= 1) return 90;
  if (distance <= 2) return 80;
  if (distance <= 3) return 70;
  if (distance <= 5) return 50;
  return 30;
};

const roadScore = (distance) => {
  if (distance <= 0.1) return 100;
  if (distance <= 0.25) return 90;
  if (distance <= 0.5) return 80;
  if (distance <= 1) return 60;
  if (distance <= 2) return 40;
  return 20;
};

const riverPenalty = (distance) => {
  if (distance <= 0.05) return 25;
  if (distance <= 0.1) return 10;
  return 0;
};

const calculateAreaScore = (
  kelas,
  hospitalDistance,
  puskesmasDistance,
  educationDistance,
  riverDistance,
  roadDistance,
  weights
) => {
  const safeWeights = weights || {
    suitability: 40,
    road: 20,
    hospital: 15,
    puskesmas: 15,
    education: 10,
  };

  const kelasNumber = Number(kelas || 0);
  const kelasScore = kelasNumber * 25;

  const totalWeight =
    safeWeights.suitability +
    safeWeights.road +
    safeWeights.hospital +
    safeWeights.puskesmas +
    safeWeights.education;

  if (!totalWeight) return 0;

  const positiveScore =
    (
      kelasScore * safeWeights.suitability +
      roadScore(roadDistance) * safeWeights.road +
      distanceScore(hospitalDistance) * safeWeights.hospital +
      distanceScore(puskesmasDistance) * safeWeights.puskesmas +
      distanceScore(educationDistance) * safeWeights.education
    ) / totalWeight;

  const finalScore = Math.max(
    0,
    Math.min(100, positiveScore - riverPenalty(riverDistance))
  );

  return Number(finalScore.toFixed(1));
};

const findNearestFacility = (center, data, fallbackName) => {
  if (!center || !data?.features?.length) return null;

  let nearest = null;
  let minDist = Infinity;

  for (const feature of data.features) {
    if (!isValidPointCoord(feature.geometry)) continue;

    const lng = Number(feature.geometry.coordinates[0]);
    const lat = Number(feature.geometry.coordinates[1]);

    const distance = haversineKm(center.lat, center.lng, lat, lng);

    if (distance < minDist) {
      minDist = distance;
      nearest = {
        name:
          feature.properties?.NAMOBJ ||
          feature.properties?.Nama ||
          fallbackName,
        distance: Number(distance.toFixed(2)),
      };
    }
  }

  return nearest;
};

const findNearestFacilities = (center, data, fallbackName, limit = 3) => {
  if (!center || !data?.features?.length) return [];

  return data.features
    .filter((feature) => isValidPointCoord(feature.geometry))
    .map((feature) => {
      const lng = Number(feature.geometry.coordinates[0]);
      const lat = Number(feature.geometry.coordinates[1]);

      const distance = haversineKm(center.lat, center.lng, lat, lng);

      return {
        name:
          feature.properties?.NAMOBJ ||
          feature.properties?.Nama ||
          fallbackName,
        distance: Number(distance.toFixed(2)),
      };
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
};

const findNearestRiverDistance = (center, riverData) => {
  if (!center || !riverData?.features?.length) return 999;

  let nearest = Infinity;

  riverData.features.forEach((feature) => {
    const geometry = feature.geometry;
    if (!geometry) return;

    const checkPoint = (point) => {
      if (!point || point.length < 2) return;

      const lng = Number(point[0]);
      const lat = Number(point[1]);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const distance = haversineKm(center.lat, center.lng, lat, lng);
      nearest = Math.min(nearest, distance);
    };

    if (geometry.type === "LineString") {
      geometry.coordinates.forEach(checkPoint);
    }

    if (geometry.type === "MultiLineString") {
      geometry.coordinates.forEach((line) => {
        line.forEach(checkPoint);
      });
    }
  });

  return Number(nearest.toFixed(2));
};

const findNearestRoadDistance = (center, roadData) => {
  return findNearestRiverDistance(center, roadData);
};

const sanitize = (value) =>
  String(value ?? "").replace(/[<>"'&]/g, (char) => {
    const map = {
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
      "&": "&amp;",
    };

    return map[char];
  });

const BASEMAPS = {
  osm: {
    name: "OSM",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
  },
  dark: {
    name: "Dark",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; CARTO",
  },
  satellite: {
    name: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri",
  },
};

const hospitalIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/4320/4320371.png",
  iconSize: [30, 30],
  iconAnchor: [15, 30],
  popupAnchor: [0, -30],
});

const puskesmasIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/2966/2966327.png",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
});

const educationIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/3976/3976625.png",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
});

const pdfAreaIcon = L.divIcon({
  className: "pdf-area-marker",
  html: `
    <div style="
      transform: translate(-50%, -100%);
      display: flex;
      align-items: center;
      gap: 6px;
      background: #111827;
      color: #ffffff;
      border: 2px solid #10b981;
      border-radius: 999px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 8px 20px rgba(0,0,0,.35);
    ">
      <span style="font-size: 15px; line-height: 1;">📍</span>
      <span>Area Analisis</span>
    </div>
  `,
  iconSize: [1, 1],
  iconAnchor: [0, 0],
});

const LEGEND_ITEMS = [
  { label: "Sangat Sesuai", color: "#00c853" },
  { label: "Sesuai", color: "#69f0ae" },
  { label: "Sedang", color: "#ffab00" },
  { label: "Tidak Sesuai", color: "#ff1744" },
];

const LAYER_CONFIGS = [
  { id: "suit", label: "Kesesuaian Lahan", stateKey: "showSuitability" },
  { id: "landuse", label: "Tutupan Lahan", stateKey: "showLanduse" },
  { id: "hosp", label: "Rumah Sakit", stateKey: "showHospitals" },
  { id: "pusk", label: "Puskesmas", stateKey: "showPuskesmas" },
  { id: "educ", label: "Pendidikan", stateKey: "showEducation" },

];

function SearchControl() {
  const map = useMap();
  const controlRef = useRef(null);

  useEffect(() => {
    if (controlRef.current) return;

    const geocoder = L.Control.geocoder({
      defaultMarkGeocode: true,
      placeholder: "Cari lokasi di Samarinda...",
      position: "topleft",
      geocoder: L.Control.Geocoder.nominatim({
        geocodingQueryParams: { "accept-language": "id" },
      }),
    }).on("markgeocode", (e) => {
      map.fitBounds(e.geocode.bbox.pad(0.1));
    });

    geocoder.addTo(map);
    controlRef.current = geocoder;

    return () => {
      if (controlRef.current) {
        try {
          map.removeControl(controlRef.current);
        } catch (_) {}
        controlRef.current = null;
      }
    };
  }, [map]);

  return null;
}

function CoordinateTracker() {
  const [position, setPosition] = useState({
    lat: -0.5022,
    lng: 117.1537,
    zoom: 11,
  });

  const rafRef = useRef(null);

  useMapEvents({
    mousemove(e) {
      if (rafRef.current) return;

      rafRef.current = requestAnimationFrame(() => {
        setPosition((prev) => ({
          ...prev,
          lat: e.latlng.lat,
          lng: e.latlng.lng,
        }));

        rafRef.current = null;
      });
    },

    zoomend(e) {
      setPosition((prev) => ({
        ...prev,
        zoom: e.target.getZoom(),
      }));
    },
  });

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="no-pdf-capture absolute bottom-40 right-5 z-[1000] rounded-2xl border border-white/10 bg-zinc-950/80 px-4 py-3 text-xs text-zinc-200 backdrop-blur-xl shadow-2xl">
      <div>
        <span className="text-zinc-500">Lat:</span>{" "}
        {position.lat.toFixed(5)}
      </div>
      <div>
        <span className="text-zinc-500">Lng:</span>{" "}
        {position.lng.toFixed(5)}
      </div>
      <div>
        <span className="text-zinc-500">Zoom:</span> {position.zoom}
      </div>
    </div>
  );
}

function ZoomWatcher({ onZoomChange }) {
  const map = useMap();

  useEffect(() => {
    const updateZoom = () => onZoomChange(map.getZoom());

    updateZoom();
    map.on("zoomend", updateZoom);

    return () => map.off("zoomend", updateZoom);
  }, [map, onZoomChange]);

  return null;
}

function FloatingLegend() {
  return (
    <div className="no-pdf-capture absolute bottom-5 left-5 z-[1000] w-[220px] rounded-2xl border border-white/10 bg-zinc-950/80 p-4 text-sm text-white backdrop-blur-xl shadow-2xl">
      <h2 className="mb-3 font-semibold text-emerald-400">
        Legend Kesesuaian
      </h2>

      <div className="flex flex-col gap-2">
        {LEGEND_ITEMS.map((item) => (
          <div key={item.label} className="flex items-center gap-3">
            <div
              className="h-4 w-4 rounded"
              style={{ backgroundColor: item.color }}
            />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MiniMapControl() {
  const map = useMap();
  const miniMapRef = useRef(null);

  useEffect(() => {
    if (miniMapRef.current) return;

    const layer = new L.TileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    );

    const miniMap = new L.Control.MiniMap(layer, {
      toggleDisplay: true,
      minimized: false,
      position: "bottomright",
      width: 180,
      height: 120,
      zoomLevelOffset: -5,
    }).addTo(map);

    miniMapRef.current = miniMap;

    return () => {
      if (miniMapRef.current) {
        try {
          map.removeControl(miniMapRef.current);
        } catch (_) {}
        miniMapRef.current = null;
      }
    };
  }, [map]);

  return null;
}

function MapInstanceCapture({ onReady }) {
  const map = useMap();

  useEffect(() => {
    onReady(map);
  }, [map, onReady]);

  return null;
}

const findLanduseAtPoint = (center, landuseData) => {
  if (!center || !landuseData?.features?.length) return null;

  const clickedPoint = turf.point([center.lng, center.lat]);

  for (const feature of landuseData.features) {
    try {
      if (turf.booleanPointInPolygon(clickedPoint, feature)) {
        return {
          remark: feature.properties?.REMARK || "-",
          fcode: feature.properties?.FCODE || "-",
          score: feature.properties?.landuse_score ?? null,
        };
      }
    } catch {
      continue;
    }
  }

  return null;
};


export default function MapView({
  activeClasses = [1, 2, 3, 4],
  selectedArea,
  setSelectedArea,
  setStatsData,
  setTopAreas,
  selectedTopArea,
  weights,
}) {
  const [geoData, setGeoData] = useState(null);
  const [hospitalData, setHospitalData] = useState(null);
  const [puskesmasData, setPuskesmasData] = useState(null);
  const [educationData, setEducationData] = useState(null);
  const [riverData, setRiverData] = useState(null);
  const [roadData, setRoadData] = useState(null);
 const [landuseData, setLanduseData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [basemap, setBasemap] = useState("osm");
  const [layerOpacity, setLayerOpacity] = useState(0.72);
  const [showSuitability, setShowSuitability] = useState(true);
  const [showHospitals, setShowHospitals] = useState(true);
  const [showPuskesmas, setShowPuskesmas] = useState(true);
  const [showEducation, setShowEducation] = useState(true);
  const [showLanduse, setShowLanduse] = useState(false);
  const [isLayerPanelOpen, setIsLayerPanelOpen] = useState(true);
  const [mapZoom, setMapZoom] = useState(11);
  const [pdfMode, setPdfMode] = useState(false);

  const geoJsonRef = useRef(null);
  const containerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const clickTimerRef = useRef(null);
  const layerOpacityRef = useRef(layerOpacity);
  const previousBasemapRef = useRef(basemap);

  useEffect(() => {
    layerOpacityRef.current = layerOpacity;
  }, [layerOpacity]);

  const handleMapReady = useCallback((map) => {
    mapInstanceRef.current = map;
  }, []);

  const handleZoomChange = useCallback((zoom) => {
    setMapZoom(zoom);
  }, []);

  useEffect(() => {
    let alive = true;

Promise.all([
  fetch("/data/final_samarinda_suitability.geojson").then((r) =>
    r.json()
  ),
  fetch("/data/hospitals_samarinda.geojson")
    .then((r) => r.json())
    .catch(() => null),
  fetch("/data/puskesmas_samarinda.geojson")
    .then((r) => r.json())
    .catch(() => null),
  fetch("/data/education_facilities.geojson")
    .then((r) => r.json())
    .catch(() => null),
  fetch("/data/Sungai_Samarinda.geojson")
    .then((r) => r.json())
    .catch(() => null),
  fetch("/data/Jalan_Samarinda.geojson")
    .then((r) => r.json())
    .catch(() => null),
  fetch("/data/landuse_Samarinda.geojson")
    .then((r) => r.json())
    .catch(() => null),
])
      .then(([suitability, hospitals, puskesmas, education, rivers, roads, landuse]) => {
        if (!alive) return;

        if (suitability) setGeoData(suitability);
        if (hospitals) setHospitalData(hospitals);
        if (puskesmas) setPuskesmasData(puskesmas);
        if (education) setEducationData(education);
        if (rivers) setRiverData(rivers);
        if (roads) setRoadData(roads);
        if (landuse) setLanduseData(landuse);


        setLoading(false);
      })
      .catch((err) => {
        console.error("Gagal memuat data spasial:", err);
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!geoData?.features || !setStatsData) return;

    const stats = geoData.features.map((feature) => ({
      name: feature.properties?.Keterangan ?? "Tanpa Keterangan",
      value: Number(feature.properties?.Luas_ha ?? 0),
      kelas: feature.properties?.Kelas ?? 0,
    }));

    setStatsData(stats);
  }, [geoData, setStatsData]);

  useEffect(() => {
    if (
      !geoData?.features ||
      !hospitalData ||
      !puskesmasData ||
      !educationData ||
      !riverData ||
      !roadData ||
      !setTopAreas
    ) {
      return;
    }

    const rankedAreas = geoData.features
      .filter((feature) => Number(feature.properties?.Kelas) > 1)
      .map((feature) => {
        const bounds = L.geoJSON(feature).getBounds();
        const center = bounds.getCenter();

        const nearestHospital = findNearestFacility(
          center,
          hospitalData,
          "Rumah Sakit"
        );

        const nearestPuskesmas = findNearestFacility(
          center,
          puskesmasData,
          "Puskesmas"
        );

        const nearestEducation = findNearestFacility(
          center,
          educationData,
          "Pendidikan"
        );

        const nearestHospitals = findNearestFacilities(
          center,
          hospitalData,
          "Rumah Sakit"
        );

        const nearestPuskesmasList = findNearestFacilities(
          center,
          puskesmasData,
          "Puskesmas"
        );

        const nearestEducationList = findNearestFacilities(
          center,
          educationData,
          "Pendidikan"
        );

const riverDistance = findNearestRiverDistance(center, riverData);
const roadDistance = findNearestRoadDistance(center, roadData);
const landuseInfo = findLanduseAtPoint(center, landuseData);

const score = calculateAreaScore(
  feature.properties?.Kelas,
  nearestHospital?.distance ?? 99,
  nearestPuskesmas?.distance ?? 99,
  nearestEducation?.distance ?? 99,
  riverDistance,
  roadDistance,
  weights
);

        return {
          ...feature.properties,
          fid: feature.properties?.fid,
          score,
          nearestHospital,
          nearestPuskesmas,
          nearestEducation,
          nearestHospitals,
          nearestPuskesmasList,
          nearestEducationList,
          calculatedCenter: {
            lat: center.lat,
            lng: center.lng,
          },
          riverDistance,
          roadDistance,
          landuseInfo,
        };
      });

    rankedAreas.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return Number(b.Kelas || 0) - Number(a.Kelas || 0);
    });

    setTopAreas(rankedAreas.slice(0, 5));
  }, [
  geoData,
  hospitalData,
  puskesmasData,
  educationData,
  riverData,
  roadData,
  landuseData,
  weights,
  setTopAreas,
]);
  useEffect(() => {
    geoJsonRef.current?.eachLayer((layer) => {
      layer.setStyle?.({
        fillOpacity: layerOpacity,
      });
    });
  }, [layerOpacity]);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    };
  }, []);

  const filteredData = useMemo(() => {
    if (!geoData) return null;

    return {
      ...geoData,
      features: geoData.features.filter((feature) =>
        activeClasses.includes(feature.properties?.Kelas)
      ),
    };
  }, [geoData, activeClasses]);

  useEffect(() => {
  if (!selectedArea) return;

  const newScore = calculateAreaScore(
    selectedArea.Kelas,
    selectedArea.nearestHospital?.distance ?? 99,
    selectedArea.nearestPuskesmas?.distance ?? 99,
    selectedArea.nearestEducation?.distance ?? 99,
    selectedArea.riverDistance ?? 99,
    selectedArea.roadDistance ?? 99,
    weights
  );

  setSelectedArea((prev) => {
    if (!prev) return prev;

    if (
      Math.abs(
        Number(prev.recommendationScore || 0) - Number(newScore || 0)
      ) < 0.01
    ) {
      return prev;
    }

    return {
      ...prev,
      recommendationScore: newScore,
    };
  });
}, [
  weights,
  selectedArea?.Kelas,
  selectedArea?.nearestHospital?.distance,
  selectedArea?.nearestPuskesmas?.distance,
  selectedArea?.nearestEducation?.distance,
  selectedArea?.riverDistance,
  selectedArea?.roadDistance,
  setSelectedArea,
]);


  useEffect(() => {
    if (!selectedTopArea || !geoData?.features || !mapInstanceRef.current) {
      return;
    }

    const matchedFeature = geoData.features.find(
      (feature) => feature.properties?.fid === selectedTopArea.fid
    );

    if (!matchedFeature) return;

    const bounds = L.geoJSON(matchedFeature).getBounds();

    if (!bounds.isValid()) return;

    mapInstanceRef.current.flyToBounds(bounds, {
      padding: [80, 80],
      duration: 1.2,
    });

    setSelectedArea?.({
      ...matchedFeature.properties,
      nearestHospital: selectedTopArea.nearestHospital,
      nearestPuskesmas: selectedTopArea.nearestPuskesmas,
      nearestEducation: selectedTopArea.nearestEducation,
      nearestHospitals: selectedTopArea.nearestHospitals,
      nearestPuskesmasList: selectedTopArea.nearestPuskesmasList,
      nearestEducationList: selectedTopArea.nearestEducationList,
      calculatedCenter: selectedTopArea.calculatedCenter,
      recommendationScore: selectedTopArea.score,
      riverDistance: selectedTopArea.riverDistance,
      roadDistance: selectedTopArea.roadDistance,
      landuseInfo: selectedTopArea.landuseInfo,
    });
  }, [selectedTopArea, geoData, setSelectedArea]);

  useEffect(() => {
    const handlePreparePdfMap = () => {
      if (!selectedArea || !mapInstanceRef.current) return;

      previousBasemapRef.current = basemap;
      setBasemap("osm");
      setPdfMode(true);

      const center = selectedArea.calculatedCenter;

      if (center?.lat && center?.lng) {
        mapInstanceRef.current.setView([center.lat, center.lng], 15, {
          animate: false,
        });
        return;
      }

      if (!geoData?.features) return;

      const matchedFeature = geoData.features.find(
        (feature) => feature.properties?.fid === selectedArea.fid
      );

      if (!matchedFeature) return;

      const bounds = L.geoJSON(matchedFeature).getBounds();

      if (!bounds.isValid()) return;

      mapInstanceRef.current.fitBounds(bounds, {
        padding: [80, 80],
        animate: false,
        maxZoom: 15,
      });
    };

    const handleFinishPdfMap = () => {
      setPdfMode(false);
      setBasemap(previousBasemapRef.current || "osm");
    };

    window.addEventListener("prepare-pdf-map", handlePreparePdfMap);
    window.addEventListener("prepare-map-capture", handlePreparePdfMap);
    window.addEventListener("finish-pdf-map", handleFinishPdfMap);

    return () => {
      window.removeEventListener("prepare-pdf-map", handlePreparePdfMap);
      window.removeEventListener("prepare-map-capture", handlePreparePdfMap);
      window.removeEventListener("finish-pdf-map", handleFinishPdfMap);
    };
  }, [selectedArea, geoData, basemap]);

  const validHospitalMarkers = useMemo(() => {
    return (
      hospitalData?.features?.filter((feature) =>
        isValidPointCoord(feature.geometry)
      ) ?? []
    );
  }, [hospitalData]);

  const validPuskesmasMarkers = useMemo(() => {
    return (
      puskesmasData?.features?.filter((feature) =>
        isValidPointCoord(feature.geometry)
      ) ?? []
    );
  }, [puskesmasData]);

  const renderedEducationMarkers = useMemo(() => {
    if (!educationData?.features) return [];

    return educationData.features
      .filter((feature) => isValidPointCoord(feature.geometry))
      .slice(0, 80);
  }, [educationData]);

const featureStyle = useCallback(
  (feature) => {
    const isSelected =
      selectedTopArea &&
      feature.properties?.fid === selectedTopArea.fid;

    return {
      fillColor: getColor(feature.properties?.Kelas),
      fillOpacity: layerOpacity,

      weight: isSelected ? 4 : 0,
      color: isSelected ? "#00ffae" : "transparent",
    };
  },
  [layerOpacity, selectedTopArea]
);

  const onEachFeature = useCallback(
    (feature, layer) => {
      const resetStyle = () => {
        layer.setStyle?.({
          fillColor: getColor(feature.properties?.Kelas),
          weight: 0,
          color: "transparent",
          fillOpacity: layerOpacityRef.current,
        });
      };

      layer.on({
        click(e) {
          const center = {
            lat: e.latlng.lat,
            lng: e.latlng.lng,
          };

          if (clickTimerRef.current) {
            clearTimeout(clickTimerRef.current);
          }

          clickTimerRef.current = setTimeout(() => {
            const nearestHospital = findNearestFacility(
              center,
              hospitalData,
              "Rumah Sakit"
            );

            const nearestPuskesmas = findNearestFacility(
              center,
              puskesmasData,
              "Puskesmas"
            );

            const nearestEducation = findNearestFacility(
              center,
              educationData,
              "Pendidikan"
            );

            const nearestHospitals = findNearestFacilities(
              center,
              hospitalData,
              "Rumah Sakit"
            );

            const nearestPuskesmasList = findNearestFacilities(
              center,
              puskesmasData,
              "Puskesmas"
            );

            const nearestEducationList = findNearestFacilities(
              center,
              educationData,
              "Pendidikan"
            );

const riverDistance = findNearestRiverDistance(center, riverData);
const roadDistance = findNearestRoadDistance(center, roadData);
const landuseInfo = findLanduseAtPoint(center, landuseData);

const score = calculateAreaScore(
  feature.properties?.Kelas,
  nearestHospital?.distance ?? 99,
  nearestPuskesmas?.distance ?? 99,
  nearestEducation?.distance ?? 99,
  riverDistance,
  roadDistance,
  weights
);

            setSelectedArea?.({
              ...feature.properties,
              nearestHospital,
              nearestPuskesmas,
              nearestEducation,
              nearestHospitals,
              nearestPuskesmasList,
              nearestEducationList,
              calculatedCenter: center,
              recommendationScore: score,
              riverDistance,
              roadDistance,
              landuseInfo,
            });

            layer.openPopup(e.latlng);
            clickTimerRef.current = null;
          }, 150);
        },

        mouseover(e) {
          e.target.setStyle({
            weight: 2.5,
            color: "#ffffff",
            fillOpacity: Math.min(layerOpacityRef.current + 0.15, 1),
          });

          if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
            e.target.bringToFront();
          }
        },

        mouseout: resetStyle,
      });

      const properties = feature.properties ?? {};

      layer.bindPopup(
        `
        <div style="font-family:system-ui,sans-serif;min-width:240px;padding:5px;color:#111827;">
          <div style="font-size:16px;font-weight:800;margin-bottom:8px;">
            ${sanitize(properties.Keterangan ?? "Data Spasial")}
          </div>

          <div style="font-size:13px;line-height:1.6;">
            <b>Kelas:</b> ${sanitize(properties.Kelas ?? "-")}<br/>
            <b>Luas:</b> ${Number(properties.Luas_ha ?? 0).toFixed(2)} ha<br/>
            <b>Rekomendasi:</b><br/>
            <span style="color:#4b5563;">
              ${sanitize(properties.Rekomendasi ?? "Tidak ada rekomendasi.")}
            </span>
          </div>
        </div>
        `,
        {
          autoPan: false,
          keepInView: false,
        }
      );

    },
    [
  hospitalData,
  puskesmasData,
  educationData,
  riverData,
  roadData,
  landuseData,
  setSelectedArea,
  weights,
]
  );

  const handleFullscreen = useCallback(() => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(console.error);
    } else {
      document.exitFullscreen();
    }
  }, []);

  const handleResetView = useCallback(() => {
    mapInstanceRef.current?.flyTo([-0.5022, 117.1537], 11, {
      duration: 1.2,
    });
  }, []);

const layerSetters = {
  showSuitability: setShowSuitability,
  showLanduse: setShowLanduse,
  showHospitals: setShowHospitals,
  showPuskesmas: setShowPuskesmas,
  showEducation: setShowEducation,
};

const layerValues = {
  showSuitability,
  showLanduse,
  showHospitals,
  showPuskesmas,
  showEducation,
};

  return (
    <div ref={containerRef} className="relative h-full w-full bg-zinc-950">
      <div className="absolute right-5 top-1/2 z-[1000] flex -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/85 shadow-2xl backdrop-blur-xl">
        <button
          onClick={handleFullscreen}
          className="flex h-12 w-12 items-center justify-center text-zinc-200 transition hover:bg-emerald-400 hover:text-zinc-950"
          title="Fullscreen"
        >
          <Maximize2 size={20} />
        </button>

        <button
          onClick={handleResetView}
          className="flex h-12 w-12 items-center justify-center border-t border-white/10 text-zinc-200 transition hover:bg-emerald-400 hover:text-zinc-950"
          title="Reset View"
        >
          <Home size={20} />
        </button>
      </div>

      <div className="absolute right-5 top-5 z-[1000] w-[260px] rounded-3xl border border-white/10 bg-zinc-950/85 p-4 text-white backdrop-blur-xl shadow-2xl">
        <div className="mb-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-400">
            <Layers size={16} /> Basemap
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(BASEMAPS).map(([key, item]) => (
              <button
                key={key}
                onClick={() => setBasemap(key)}
                className={`rounded-xl px-3 py-2 text-xs transition-all ${
                  basemap === key
                    ? "bg-emerald-400 font-medium text-zinc-950"
                    : "bg-white/10 text-zinc-300 hover:bg-white/20"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 pt-4">
          <button
            onClick={() => setIsLayerPanelOpen((value) => !value)}
            className="mb-3 flex w-full items-center justify-between text-sm font-semibold text-emerald-400"
          >
            <span>Layer Control</span>
            <ChevronDown
              size={16}
              className={`transition-transform duration-300 ${
                isLayerPanelOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {isLayerPanelOpen && (
            <div className="flex max-h-[220px] flex-col gap-3 overflow-y-auto pr-1 text-sm">
              {LAYER_CONFIGS.map((layer) => (
                <label
                  key={layer.id}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2 transition-all hover:bg-white/10"
                >
                  <span>{layer.label}</span>

                  <input
                    type="checkbox"
                    checked={layerValues[layer.stateKey]}
                    onChange={() =>
                      layerSetters[layer.stateKey]((value) => !value)
                    }
                    className="h-4 w-4 cursor-pointer accent-emerald-400"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="mb-3 text-sm font-semibold text-emerald-400">
            Opacity Layer
          </div>

          <input
            type="range"
            min="0.2"
            max="1"
            step="0.05"
            value={layerOpacity}
            onChange={(e) => setLayerOpacity(Number(e.target.value))}
            className="w-full cursor-pointer accent-emerald-400"
          />

          <div className="mt-2 text-xs text-zinc-400">
            {Math.round(layerOpacity * 100)}%
          </div>
        </div>
      </div>

      {loading && (
        <div className="absolute inset-0 z-[1010] flex items-center justify-center bg-zinc-950/90 text-white backdrop-blur-md">
          <div className="animate-pulse rounded-3xl border border-white/10 bg-white/5 px-6 py-4 text-sm text-zinc-300">
            Memuat rangkaian data spasial Samarinda...
          </div>
        </div>
      )}

      <div id="map-only" className="h-full w-full">
        <MapContainer
          center={[-0.5022, 117.1537]}
          zoom={11}
          preferCanvas={true}
          className="h-full w-full"
        >
        <MapInstanceCapture onReady={handleMapReady} />

        {!pdfMode && (
          <>
            <SearchControl />
            <CoordinateTracker />
            <ZoomWatcher onZoomChange={handleZoomChange} />
            <FloatingLegend />
            <MiniMapControl />
          </>
        )}

        <TileLayer
          key={basemap}
          attribution={BASEMAPS[basemap].attribution}
          url={BASEMAPS[basemap].url}
          crossOrigin="anonymous"
        />

        {pdfMode && selectedArea?.calculatedCenter && (
          <Marker
            position={[
              selectedArea.calculatedCenter.lat,
              selectedArea.calculatedCenter.lng,
            ]}
            icon={pdfAreaIcon}
            interactive={false}
          />
        )}

        {showSuitability && !pdfMode && filteredData && (
          <GeoJSON
            ref={geoJsonRef}
            key={`geojson-${
  activeClasses.join("-")
}-${selectedTopArea?.fid || "none"}-${weights.suitability}-${weights.road}-${weights.hospital}-${weights.puskesmas}-${weights.education}`}
            data={filteredData}
            style={featureStyle}
            onEachFeature={onEachFeature}
          />
        )}

        {showLanduse && !pdfMode && landuseData && (
  <GeoJSON
    data={landuseData}
    style={(feature) => ({
      fillColor: getLanduseColor(feature.properties?.REMARK),
      color: "#ffffff",
      weight: 0.4,
      fillOpacity: 0.45,
    })}
  />
)}

        {showHospitals &&
          !pdfMode &&
          validHospitalMarkers.map((feature, index) => {
            const lng = Number(feature.geometry.coordinates[0]);
            const lat = Number(feature.geometry.coordinates[1]);

            return (
              <Marker
                key={`hospital-${index}`}
                position={[lat, lng]}
                icon={hospitalIcon}
              >
                <Popup>
                  <div className="p-1 text-zinc-900">
                    <h2 className="text-sm font-bold">
                      {feature.properties?.NAMOBJ ?? "Rumah Sakit"}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Fasilitas Kesehatan
                    </p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

        {showPuskesmas &&
          !pdfMode &&
          validPuskesmasMarkers.map((feature, index) => {
            const lng = Number(feature.geometry.coordinates[0]);
            const lat = Number(feature.geometry.coordinates[1]);

            return (
              <Marker
                key={`puskesmas-${index}`}
                position={[lat, lng]}
                icon={puskesmasIcon}
              >
                <Popup>
                  <div className="p-1 text-zinc-900">
                    <h2 className="text-sm font-bold">
                      {feature.properties?.NAMOBJ ?? "Puskesmas"}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Pusat Kesehatan Masyarakat
                    </p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

        {showEducation &&
          !pdfMode &&
          mapZoom >= 13 &&
          renderedEducationMarkers.map((feature, index) => {
            const lng = Number(feature.geometry.coordinates[0]);
            const lat = Number(feature.geometry.coordinates[1]);

            return (
              <Marker
                key={`education-${index}`}
                position={[lat, lng]}
                icon={educationIcon}
              >
                <Popup>
                  <div className="p-1 text-zinc-900">
                    <h2 className="text-sm font-bold">
                      {feature.properties?.NAMOBJ ?? "Fasilitas Pendidikan"}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      {feature.properties?.REMARK ?? "Pendidikan"}
                    </p>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}