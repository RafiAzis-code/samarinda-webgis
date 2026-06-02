import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  Map,
  Trees,
  BarChart3,
  SlidersHorizontal,
  Info,
} from "lucide-react";
import StatsCard from "./StatsCard";
import SuitabilityChart from "./SuitabilityChart";

const filterItems = [
  { label: "Sangat Sesuai", value: 4, color: "bg-green-500" },
  { label: "Sesuai", value: 3, color: "bg-emerald-300" },
  { label: "Sedang", value: 2, color: "bg-amber-400" },
  { label: "Tidak Sesuai", value: 1, color: "bg-red-500" },
];

const tabs = [
  { id: "summary", label: "Ringkasan", icon: BarChart3 },
  { id: "analysis", label: "Analisis", icon: Info },
  { id: "filter", label: "Filter", icon: SlidersHorizontal },
];

const ANALYSIS_PRESETS = {
  Umum: {
    suitability: 40,
    road: 20,
    hospital: 15,
    puskesmas: 15,
    education: 10,
  },
  Keluarga: {
    suitability: 25,
    road: 15,
    hospital: 25,
    puskesmas: 15,
    education: 20,
  },
  Developer: {
    suitability: 45,
    road: 30,
    hospital: 10,
    puskesmas: 5,
    education: 10,
  },
  Investor: {
    suitability: 30,
    road: 30,
    hospital: 15,
    puskesmas: 10,
    education: 15,
  },
};

const WEIGHT_ITEMS = [
  { key: "suitability", label: "Kesesuaian Lahan" },
  { key: "road", label: "Akses Jalan" },
  { key: "hospital", label: "Rumah Sakit" },
  { key: "puskesmas", label: "Puskesmas" },
  { key: "education", label: "Pendidikan" },
];

const getAccessQuality = (distance) => {
  if (distance <= 1) return "Sangat Baik";
  if (distance <= 3) return "Baik";
  if (distance <= 5) return "Sedang";
  return "Kurang";
};

const getRecommendationBadge = (kelas) => {
  switch (Number(kelas)) {
    case 4:
      return {
        label: "Prioritas Utama",
        className: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30",
      };
    case 3:
      return {
        label: "Layak",
        className: "bg-green-400/15 text-green-300 border-green-400/30",
      };
    case 2:
      return {
        label: "Perlu Kajian",
        className: "bg-amber-400/15 text-amber-300 border-amber-400/30",
      };
    default:
      return {
        label: "Tidak Direkomendasikan",
        className: "bg-red-400/15 text-red-300 border-red-400/30",
      };
  }
};

const getScoreLabel = (score) => {
  if (score >= 80) return "⭐⭐⭐⭐ Sangat Direkomendasikan";
  if (score >= 60) return "⭐⭐⭐ Direkomendasikan";
  if (score >= 40) return "⭐⭐ Perlu Kajian";
  return "⭐ Kurang Direkomendasikan";
};

const getLanduseLabel = (area) => area?.landuseInfo?.remark || "Belum terdeteksi";

const getLanduseScoreLabel = (score) => {
  if (score === null || score === undefined) return "-";
  return `${score}/5`;
};

const getDashboardSummary = (statsData = []) => {
  const totalArea = statsData.reduce(
    (sum, item) => sum + Number(item.value || 0),
    0
  );

  const idealArea = statsData
    .filter((item) => Number(item.kelas) === 3 || Number(item.kelas) === 4)
    .reduce((sum, item) => sum + Number(item.value || 0), 0);

  const idealPercent = totalArea > 0 ? (idealArea / totalArea) * 100 : 0;

  return {
    totalArea,
    idealPercent,
  };
};

const getRecommendationReasons = (area) => {
  if (!area) return { positives: [], warnings: [] };

  const positives = [];
  const warnings = [];

  if (Number(area.Kelas) === 4) {
    positives.push("Kelas lahan sangat sesuai untuk permukiman");
  } else if (Number(area.Kelas) === 3) {
    positives.push("Kelas lahan layak untuk pengembangan permukiman");
  } else if (Number(area.Kelas) === 2) {
    warnings.push("Perlu kajian tambahan sebelum pengembangan");
  }

  if (area.nearestHospital?.distance <= 3) {
    positives.push("Akses rumah sakit tergolong baik");
  } else {
    warnings.push("Jarak rumah sakit relatif jauh");
  }

  if (area.nearestPuskesmas?.distance <= 2) {
    positives.push("Akses puskesmas sangat mendukung");
  } else {
    warnings.push("Jarak puskesmas perlu diperhatikan");
  }

  if (area.nearestEducation?.distance <= 1) {
    positives.push("Dekat dengan fasilitas pendidikan");
  } else {
    warnings.push("Akses pendidikan tidak terlalu dekat");
  }

  if (area.riverDistance !== undefined) {
    if (area.riverDistance <= 0.05) {
      warnings.push("Sangat dekat dengan sungai, risiko banjir perlu diperhatikan");
    } else if (area.riverDistance <= 0.1) {
      warnings.push("Dekat dengan sungai");
    } else {
      positives.push("Jarak dari sungai relatif aman");
    }
  }

  if (area.roadDistance !== undefined) {
    if (area.roadDistance <= 0.5) {
      positives.push("Akses jalan sangat baik");
    } else if (area.roadDistance <= 1) {
      positives.push("Akses jalan cukup baik");
    } else {
      warnings.push("Akses jalan relatif jauh");
    }
  }

  if (area.landuseInfo?.remark && area.landuseInfo.remark !== "-") {
    positives.push(`Tutupan lahan teridentifikasi sebagai ${area.landuseInfo.remark}`);
  } else {
    warnings.push("Jenis tutupan lahan belum terdeteksi pada titik area ini");
  }

  return { positives, warnings };
};

const getSummaryInsights = (statsData, topAreas) => {
  const totalArea = statsData.reduce(
    (sum, item) => sum + Number(item.value || 0),
    0
  );

  const idealArea = statsData
    .filter((item) => Number(item.kelas) === 3 || Number(item.kelas) === 4)
    .reduce((sum, item) => sum + Number(item.value || 0), 0);

  const idealPercent = totalArea > 0 ? (idealArea / totalArea) * 100 : 0;

  const bestArea = topAreas?.[0];

  return [
    `${idealPercent.toFixed(1)}% area tergolong layak untuk pengembangan permukiman.`,
    bestArea
      ? `Area terbaik saat ini adalah kategori ${bestArea.Keterangan} dengan skor ${Number(
          bestArea.score || 0
        ).toFixed(1)}%.`
      : "Belum ada area rekomendasi yang dihitung.",
    "Faktor akses fasilitas dan kondisi lingkungan digunakan untuk menilai prioritas area.",
  ];
};

const safeFilename = (value) =>
  String(value || "area")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, "-")
    .toLowerCase();

const getRankingLabel = (fid, topAreas) => {
  const index = topAreas.findIndex(
    (area) => area.fid === fid
  );

  if (index === 0) return "🥇 #1";
  if (index === 1) return "🥈 #2";
  if (index === 2) return "🥉 #3";

  return null;
};

export default function Sidebar({
  activeClasses,
  setActiveClasses,
  selectedArea,
  statsData,
  topAreas,
  setSelectedTopArea,
  weights,
  setWeights,
  analysisMode,
  setAnalysisMode,
}) {
  const [activeTab, setActiveTab] = useState("summary");

  const toggleClass = (value) => {
    if (activeClasses.includes(value)) {
      setActiveClasses(activeClasses.filter((c) => c !== value));
    } else {
      setActiveClasses([...activeClasses, value]);
    }
  };

  const totalWeight = WEIGHT_ITEMS.reduce(
    (sum, item) => sum + Number(weights[item.key] || 0),
    0
  );

  const applyPreset = (mode) => {
    setAnalysisMode(mode);

    if (ANALYSIS_PRESETS[mode]) {
      setWeights(ANALYSIS_PRESETS[mode]);
    }
  };

  const normalizeWeights = (changedKey, newValue) => {
    const weightKeys = WEIGHT_ITEMS.map((item) => item.key);
    const otherKeys = weightKeys.filter((key) => key !== changedKey);
    const remaining = 100 - newValue;

    const currentOtherTotal = otherKeys.reduce(
      (sum, key) => sum + Number(weights[key] || 0),
      0
    );

    const nextWeights = {
      ...weights,
      [changedKey]: newValue,
    };

    otherKeys.forEach((key) => {
      nextWeights[key] =
        currentOtherTotal > 0
          ? Math.round((Number(weights[key] || 0) / currentOtherTotal) * remaining)
          : Math.floor(remaining / otherKeys.length);
    });

    const total = weightKeys.reduce(
      (sum, key) => sum + Number(nextWeights[key] || 0),
      0
    );

    const diff = 100 - total;

    if (diff !== 0 && otherKeys.length > 0) {
      nextWeights[otherKeys[0]] += diff;
    }

    setWeights(nextWeights);
    setAnalysisMode("Custom");
  };

  const reasons = getRecommendationReasons(selectedArea);
  const summaryInsights = getSummaryInsights(statsData, topAreas);
  const dashboardSummary = getDashboardSummary(statsData);

const handleDownloadReport = async () => {
    if (!selectedArea) {
      alert("Pilih area pada peta terlebih dahulu.");
      return;
    }

    const doc = new jsPDF("p", "mm", "a4");
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginX = 14;
    const contentWidth = pageWidth - marginX * 2;
    let y = 15;

    const slate900 = [15, 23, 42];
    const slate700 = [51, 65, 85];
    const slate600 = [71, 85, 105];
    const slate500 = [100, 116, 139];
    const slate400 = [148, 163, 184];
    const slate200 = [226, 232, 240];
    const slate100 = [241, 245, 249];
    const slate50 = [248, 250, 252];
    const emerald500 = [16, 185, 129];
    const emerald700 = [4, 120, 87];


    const checkPage = (extraSpace = 12) => {
      if (y + extraSpace > pageHeight - 16) {
        drawFooter();
        doc.addPage();
        y = 20;
        return true;
      }
      return false;
    };

    const drawFooter = () => {
      doc.setDrawColor(...slate200);
      doc.setLineWidth(0.3);
      doc.line(marginX, pageHeight - 14, pageWidth - marginX, pageHeight - 14);

      doc.setFont("Helvetica", "italic");
      doc.setFontSize(7);
      doc.setTextColor(...slate400);
      doc.text(
        "Laporan ini dibuat otomatis oleh Samarinda WebGIS Smart Settlement Recommendation System.",
        marginX,
        pageHeight - 9
      );

      doc.text(
        `Halaman ${doc.internal.getNumberOfPages()}`,
        pageWidth - marginX - 18,
        pageHeight - 9
      );
    };

    const drawCard = (startY, height, title) => {
      doc.setFillColor(...slate50);
      doc.setDrawColor(...slate200);
      doc.setLineWidth(0.3);
      doc.roundedRect(marginX, startY, contentWidth, height, 3, 3, "FD");

      doc.setFillColor(...slate100);
      doc.roundedRect(marginX, startY, contentWidth, 10, 3, 3, "F");
      doc.rect(marginX, startY + 7, contentWidth, 3, "F");

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...slate900);
      doc.text(title, marginX + 5, startY + 6.5);
    };

    const drawBadge = (text, statusType, startX, startY) => {
      let bgColor = slate100;
      let textColor = slate500;

      if (
        statusType === "Sangat Baik" ||
        text === "Sangat Sesuai" ||
        statusType === "Prioritas Utama"
      ) {
        bgColor = [220, 252, 231];
        textColor = [21, 128, 61];
      } else if (
        statusType === "Baik" ||
        text === "Sesuai" ||
        statusType === "Layak"
      ) {
        bgColor = [204, 251, 241];
        textColor = [13, 148, 136];
      } else if (
        statusType === "Sedang" ||
        text === "Sedang" ||
        statusType === "Perlu Kajian"
      ) {
        bgColor = [254, 243, 199];
        textColor = [180, 83, 9];
      } else if (
        statusType === "Kurang" ||
        text === "Tidak Sesuai" ||
        statusType === "Tidak Direkomendasikan"
      ) {
        bgColor = [254, 226, 226];
        textColor = [185, 28, 28];
      }

      const label = String(text || "-");
      const textWidth = doc.getTextWidth(label) + 7;

      doc.setFillColor(...bgColor);
      doc.roundedRect(startX, startY - 3.5, textWidth, 5.5, 1.5, 1.5, "F");

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...textColor);
      doc.text(label, startX + 3.5, startY);
    };

    const drawRowInfo = (label, value, itemY, isBadge = false, badgeType = "") => {
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...slate600);
      doc.text(label, marginX + 6, itemY);

      if (isBadge) {
        drawBadge(value, badgeType || value, marginX + 45, itemY);
      } else {
        doc.setFont("Helvetica", "normal");
        doc.setTextColor(...slate900);
        const lines = doc.splitTextToSize(String(value ?? "-"), contentWidth - 55);
        doc.text(lines[0], marginX + 45, itemY);
      }
    };

    const drawRowAkses = (label, name, dist, quality, itemY) => {
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...slate600);
      doc.text(label, marginX + 6, itemY);

      doc.setFont("Helvetica", "normal");
      doc.setTextColor(...slate900);

      const distance = Number.isFinite(Number(dist)) ? Number(dist) : 0;
      let detailText = `${distance.toFixed(2)} km`;

      if (name) {
        detailText = `${name} (${distance.toFixed(2)} km)`;
      }

      const truncatedText = doc.splitTextToSize(detailText, contentWidth - 88)[0];
      doc.text(truncatedText, marginX + 45, itemY);

      if (quality) {
        drawBadge(quality, quality, pageWidth - marginX - 30, itemY);
      }
    };

    const score = Number(selectedArea.recommendationScore || 0);
    const recBadge = getRecommendationBadge(selectedArea.Kelas);

    const conclusion =
      score >= 80
        ? "Area ini sangat direkomendasikan untuk pengembangan pemukiman baru karena memiliki kelas kesesuaian lahan yang optimal serta didukung aksesibilitas infrastruktur publik dan fasilitas pendukung yang memadai."
        : score >= 60
        ? "Area ini direkomendasikan untuk pengembangan pemukiman, namun perencana perlu memperhatikan beberapa faktor batasan wilayah atau jarak fasilitas tertentu."
        : score >= 40
        ? "Area ini memerlukan kajian teknis tambahan sebelum diputuskan untuk pengembangan pemukiman akibat keterbatasan akses fasilitas penunjang atau kondisi fisik lingkungan."
        : "Area ini kurang direkomendasikan untuk pengembangan pemukiman. Disarankan mencari alternatif lokasi lain yang memiliki skor kelayakan lebih tinggi.";

    // ==========================================
    // HEADER LAPORAN
    // ==========================================
    doc.setFillColor(236, 253, 245);
    doc.rect(0, 0, pageWidth, 38, "F");

    doc.setFillColor(...emerald500);
    doc.circle(marginX + 6, 13, 4.5, "F");

    doc.setFont("Helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(...slate900);
    doc.text("Samarinda WebGIS", marginX + 15, 12);

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate600);
    doc.text("Smart Settlement Recommendation System", marginX + 15, 19);

    const dateStr = new Date().toLocaleDateString("id-ID", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    doc.setFontSize(8);
    doc.setTextColor(...slate500);
    doc.text(
      `Tanggal: ${dateStr}`,
      pageWidth - marginX - doc.getTextWidth(`Tanggal: ${dateStr}`),
      12
    );

    doc.setFont("Helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...slate900);
    doc.text("LAPORAN ANALISIS REKOMENDASI PEMUKIMAN", marginX, 32);

    y = 46;

// ==========================================
// SCREENSHOT PETA
// ==========================================
try {
  window.dispatchEvent(new Event("prepare-pdf-map"));

  await new Promise((resolve) => setTimeout(resolve, 1400));

  const mapElement = document.querySelector("#map-only .leaflet-container");

  if (mapElement) {
    const canvas = await html2canvas(mapElement, {
      scale: 1,
      useCORS: true,
      allowTaint: false,
      logging: false,
      backgroundColor: "#ffffff",
      ignoreElements: (element) => {
        return (
          element.classList?.contains("no-pdf-capture") ||
          element.classList?.contains("leaflet-control-container") ||
          element.classList?.contains("leaflet-control") ||
          element.classList?.contains("leaflet-control-zoom") ||
          element.classList?.contains("leaflet-control-geocoder") ||
          element.classList?.contains("leaflet-control-minimap") ||
          element.classList?.contains("leaflet-popup") ||
          element.classList?.contains("leaflet-popup-pane") ||
          element.classList?.contains("leaflet-tooltip-pane")
        );
      },
    });

    const mapImage = canvas.toDataURL("image/png");

    checkPage(84);
    drawCard(y, 98, "PETA AREA ANALISIS");

    doc.addImage(
      mapImage,
      "PNG",
      marginX + 10,
      y + 14,
      contentWidth - 20,
      78
    );

    y += 106;
  } else {
    checkPage(22);
    drawCard(y, 20, "PETA AREA ANALISIS");

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Elemen peta tidak ditemukan pada halaman.",
      marginX + 5,
      y + 15
    );

    y += 28;
  }
} catch (error) {
  console.error("Gagal mengambil screenshot peta:", error);

  checkPage(22);
  drawCard(y, 20, "PETA AREA ANALISIS");

  doc.setFont("Helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Screenshot peta tidak dapat dimuat pada laporan ini.",
    marginX + 5,
    y + 15
  );

  y += 28;
} finally {
  window.dispatchEvent(new Event("finish-pdf-map"));
}

    // ==========================================
    // KARTU 1: INFORMASI AREA
    // ==========================================
    checkPage(55);
    const card1Height = 56;
    drawCard(y, card1Height, "INFORMASI AREA");

    let itemY = y + 16;

    drawRowInfo("Keterangan", selectedArea.Keterangan, itemY, true, selectedArea.Keterangan);
    itemY += 7;
    drawRowInfo("Kelas Lahan", selectedArea.Kelas, itemY);
    itemY += 7;
    drawRowInfo("Luas Wilayah", `${Number(selectedArea.Luas_ha || 0).toFixed(2)} ha`, itemY);
    itemY += 7;
    drawRowInfo("Tutupan Lahan", getLanduseLabel(selectedArea), itemY);
    itemY += 7;
    drawRowInfo("Rekomendasi", recBadge.label, itemY, true, recBadge.label);
    itemY += 7;
    drawRowInfo("Skor Kelayakan", `${score.toFixed(1)}%`, itemY);

    y += card1Height + 6;

    // ==========================================
    // KARTU 2: FASILITAS DAN AKSES TERDEKAT
    // ==========================================
    checkPage(55);
    const card2Height = 48;
    drawCard(y, card2Height, "FASILITAS DAN AKSES TERDEKAT");

    itemY = y + 16;

    if (selectedArea.nearestHospital) {
      drawRowAkses(
        "Rumah Sakit",
        selectedArea.nearestHospital.name,
        selectedArea.nearestHospital.distance,
        getAccessQuality(selectedArea.nearestHospital.distance),
        itemY
      );
    } else {
      drawRowAkses("Rumah Sakit", "Tidak tersedia", 0, "Kurang", itemY);
    }

    itemY += 7;

    if (selectedArea.nearestPuskesmas) {
      drawRowAkses(
        "Puskesmas",
        selectedArea.nearestPuskesmas.name,
        selectedArea.nearestPuskesmas.distance,
        getAccessQuality(selectedArea.nearestPuskesmas.distance),
        itemY
      );
    } else {
      drawRowAkses("Puskesmas", "Tidak tersedia", 0, "Kurang", itemY);
    }

    itemY += 7;

    if (selectedArea.nearestEducation) {
      drawRowAkses(
        "Pendidikan",
        selectedArea.nearestEducation.name,
        selectedArea.nearestEducation.distance,
        getAccessQuality(selectedArea.nearestEducation.distance),
        itemY
      );
    } else {
      drawRowAkses("Pendidikan", "Tidak tersedia", 0, "Kurang", itemY);
    }

    itemY += 7;

    drawRowAkses(
      "Jarak Sungai",
      "",
      selectedArea.riverDistance !== undefined ? selectedArea.riverDistance : 0,
      selectedArea.riverDistance !== undefined
        ? selectedArea.riverDistance <= 0.05
          ? "Kurang"
          : selectedArea.riverDistance <= 0.1
          ? "Sedang"
          : "Sangat Baik"
        : "",
      itemY
    );

    itemY += 7;

    drawRowAkses(
      "Akses Jalan",
      "",
      selectedArea.roadDistance !== undefined ? selectedArea.roadDistance : 0,
      selectedArea.roadDistance !== undefined
        ? getAccessQuality(selectedArea.roadDistance)
        : "",
      itemY
    );

    y += card2Height + 6;

    // ==========================================
    // KARTU 3: SKOR RINGKAS
    // ==========================================
    checkPage(34);
    const scoreCardHeight = 32;
    drawCard(y, scoreCardHeight, "SKOR REKOMENDASI");

    doc.setFont("Helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(...emerald700);
    doc.text(`${score.toFixed(1)}%`, marginX + 6, y + 24);

    doc.setFont("Helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...slate700);
    doc.text(getScoreLabel(score).replace(/⭐/g, "").trim(), marginX + 45, y + 21);

    const barX = marginX + 45;
    const barY = y + 25;
    const barWidth = contentWidth - 55;

    doc.setFillColor(...slate200);
    doc.roundedRect(barX, barY, barWidth, 4, 1.5, 1.5, "F");

    doc.setFillColor(...emerald500);
    doc.roundedRect(barX, barY, Math.max(0, Math.min(barWidth, barWidth * (score / 100))), 4, 1.5, 1.5, "F");

    y += scoreCardHeight + 6;

    // ==========================================
    // KARTU 4: FAKTOR PENDUKUNG & CATATAN
    // ==========================================
    checkPage(40);

    const posList =
      reasons.positives.length > 0
        ? reasons.positives
        : ["Belum ada faktor pendukung utama."];

    const warnList =
      reasons.warnings.length > 0
        ? reasons.warnings
        : ["Tidak ada catatan besar."];

    const posLines = posList.flatMap((item) =>
      doc.splitTextToSize(item, contentWidth - 24)
    );

    const warnLines = warnList.flatMap((item) =>
      doc.splitTextToSize(item, contentWidth - 24)
    );

    const card3Height = 25 + posLines.length * 5.5 + warnLines.length * 5.5 + 10;

    checkPage(card3Height);
    drawCard(y, card3Height, "ANALISIS FAKTOR LINGKUNGAN & CATATAN");

    itemY = y + 16;

    doc.setFont("Helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(21, 128, 61);
    doc.text("Faktor Pendukung:", marginX + 6, itemY);
    itemY += 5.5;

    doc.setFont("Helvetica", "normal");
    doc.setTextColor(...slate700);

    posList.forEach((item) => {
      const lines = doc.splitTextToSize(item, contentWidth - 24);
      lines.forEach((line, lineIndex) => {
        doc.setTextColor(21, 128, 61);
        if (lineIndex === 0) doc.text("✓", marginX + 10, itemY);

        doc.setTextColor(...slate700);
        doc.text(line, marginX + 16, itemY);
        itemY += 5.5;
      });
    });

    itemY += 3;

    doc.setFont("Helvetica", "bold");
    doc.setTextColor(180, 83, 9);
    doc.text("Faktor Catatan / Batasan Wilayah:", marginX + 6, itemY);
    itemY += 5.5;

    doc.setFont("Helvetica", "normal");

    warnList.forEach((item) => {
      const lines = doc.splitTextToSize(item, contentWidth - 24);
      lines.forEach((line, lineIndex) => {
        doc.setTextColor(180, 83, 9);
        if (lineIndex === 0) doc.text("!", marginX + 10, itemY);

        doc.setTextColor(...slate700);
        doc.text(line, marginX + 16, itemY);
        itemY += 5.5;
      });
    });

    y += card3Height + 6;

    // ==========================================
    // KARTU 5: KESIMPULAN
    // ==========================================
    const conclusionLines = doc.splitTextToSize(conclusion, contentWidth - 12);
    const card4Height = 16 + conclusionLines.length * 5;

    checkPage(card4Height);
    drawCard(y, card4Height, "KESIMPULAN AKHIR");

    itemY = y + 16;
    doc.setFont("Helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);

    conclusionLines.forEach((line) => {
      doc.text(line, marginX + 6, itemY);
      itemY += 5;
    });

    y += card4Height + 10;

    drawFooter();

    doc.save(`Laporan_WebGIS_${safeFilename(selectedArea.Keterangan)}.pdf`);
  };


  return (
    <motion.aside
      initial={{ x: -80, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.7 }}
      className="w-[380px] h-screen bg-zinc-950/95 backdrop-blur-xl border-r border-white/10 p-5 flex flex-col overflow-hidden"
    >
      <div className="mb-5">
        <div className="flex items-center gap-3 mb-2">
          <Map className="text-emerald-400" />
          <h1 className="text-3xl font-bold leading-tight">
            Samarinda WebGIS
          </h1>
        </div>

        <p className="text-zinc-400 text-sm">
          Smart Settlement Recommendation System
        </p>
      </div>

      <div className="mb-5 grid grid-cols-3 gap-2 rounded-2xl bg-white/5 p-1 border border-white/10">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-3 text-xs transition ${
                isActive
                  ? "bg-emerald-400 text-zinc-950 font-semibold"
                  : "text-zinc-400 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto pr-1 space-y-5">
        {activeTab === "summary" && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <StatsCard
                title="Total Luas"
                value={`${dashboardSummary.totalArea.toLocaleString("id-ID", {
                  maximumFractionDigits: 0,
                })} ha`}
              />
              <StatsCard
                title="Area Ideal"
                value={`${dashboardSummary.idealPercent.toFixed(1)}%`}
              />
            </div>

            <SuitabilityChart
              activeClasses={activeClasses}
              statsData={statsData}
            />

            <div className="bg-white/5 border border-white/10 rounded-3xl p-5">
              <h2 className="text-lg font-semibold mb-4 text-emerald-400">
                Insight Sistem
              </h2>

              <div className="space-y-3">
                {summaryInsights.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3 text-sm text-zinc-300 leading-relaxed"
                  >
                    <span className="text-emerald-400 font-semibold">
                      {index + 1}.
                    </span>{" "}
                    {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-3xl p-5">
              <h2 className="text-lg font-semibold mb-4 text-emerald-400">
                Top Area Rekomendasi
              </h2>

              <div className="flex flex-col gap-3">
                {topAreas?.slice(0, 3).map((item, index) => (
                  <button
                    key={item.fid ?? index}
                    onClick={() => setSelectedTopArea(item)}
                    className="w-full rounded-2xl bg-white/5 border border-white/10 p-4 text-left transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">#{index + 1}</p>

                        <p className="font-bold text-white">
                          {item.Keterangan}
                        </p>

                        <p className="text-xs text-zinc-400">
                          Luas: {Number(item.Luas_ha || 0).toFixed(2)} ha
                        </p>
                      </div>

                      <p className="text-2xl font-bold text-emerald-400">
                        {Number(item.score || 0).toFixed(1)}%
                      </p>
                    </div>

                    <p className="mt-3 text-xs text-zinc-400">
                      Lihat di peta →
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-3xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Trees size={18} className="text-emerald-400" />
                <h2 className="font-semibold text-lg">Informasi</h2>
              </div>

              <p className="text-zinc-300 leading-relaxed text-sm">
                Sistem ini menampilkan rekomendasi kesesuaian lahan permukiman
                Kota Samarinda berdasarkan analisis spasial QGIS dan fasilitas
                pendukung.
              </p>
            </div>
          </>
        )}

        {activeTab === "analysis" && (
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5">
            <h2 className="text-lg font-semibold mb-4">Area Terpilih</h2>

            {selectedArea && (
              <button
                onClick={handleDownloadReport}
                className="mb-4 w-full rounded-2xl bg-emerald-400 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300"
              >
                Unduh Laporan PDF
              </button>
            )}

            {selectedArea ? (
              <div className="space-y-4 text-sm text-zinc-300">
                <div>
                  <p className="text-zinc-500">Keterangan</p>
                  <p className="text-xl font-bold text-emerald-400">
                    {selectedArea.Keterangan}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                    <p className="text-zinc-500 text-xs">Kelas</p>
                    <p className="text-lg font-semibold">
                      {selectedArea.Kelas}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                    <p className="text-zinc-500 text-xs">Luas</p>
                    <p className="text-lg font-semibold">
                      {Number(selectedArea.Luas_ha || 0).toFixed(2)} ha
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-emerald-400/10 border border-emerald-400/20 p-3">
                  <p className="text-zinc-500 text-xs">Jenis Tutupan Lahan</p>
                  <p className="text-base font-semibold text-emerald-300">
                    {getLanduseLabel(selectedArea)}
                  </p>
                  {selectedArea.landuseInfo?.score !== null &&
                    selectedArea.landuseInfo?.score !== undefined && (
                      <p className="mt-1 text-xs text-zinc-400">
                        Skor tutupan lahan: {getLanduseScoreLabel(selectedArea.landuseInfo.score)}
                      </p>
                    )}
                </div>

                <div>
                  <p className="text-zinc-500">Rekomendasi</p>
                  <p>{selectedArea.Rekomendasi}</p>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <p className="text-zinc-500 text-sm">Skor Rekomendasi</p>
                  <p className="text-emerald-400 text-4xl font-bold">
                    {selectedArea.recommendationScore
                      ? `${selectedArea.recommendationScore.toFixed(1)}%`
                      : "0%"}
                  </p>
                  <p className="text-emerald-300 text-sm mt-1">
                    {getScoreLabel(selectedArea.recommendationScore || 0)}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4">
                  <div>
                    <p className="text-zinc-500">Rumah Sakit Terdekat</p>
                    <p>
                      {selectedArea.nearestHospital
                        ? `${
                            selectedArea.nearestHospital.name
                          } (${selectedArea.nearestHospital.distance.toFixed(
                            2
                          )} km - ${getAccessQuality(
                            selectedArea.nearestHospital.distance
                          )})`
                        : "Tidak tersedia"}
                    </p>
                  </div>

                  <div>
                    <p className="text-zinc-500">Puskesmas Terdekat</p>
                    <p>
                      {selectedArea.nearestPuskesmas
                        ? `${
                            selectedArea.nearestPuskesmas.name
                          } (${selectedArea.nearestPuskesmas.distance.toFixed(
                            2
                          )} km - ${getAccessQuality(
                            selectedArea.nearestPuskesmas.distance
                          )})`
                        : "Tidak tersedia"}
                    </p>
                  </div>

                  <div>
                    <p className="text-zinc-500">Pendidikan Terdekat</p>
                    <p>
                      {selectedArea.nearestEducation
                        ? `${
                            selectedArea.nearestEducation.name
                          } (${selectedArea.nearestEducation.distance.toFixed(
                            2
                          )} km - ${getAccessQuality(
                            selectedArea.nearestEducation.distance
                          )})`
                        : "Tidak tersedia"}
                    </p>
                  </div>

                  <div>
                    <p className="text-zinc-500">Jarak Sungai Terdekat</p>
                    <p>
                      {selectedArea.riverDistance !== undefined
                        ? `${selectedArea.riverDistance.toFixed(2)} km`
                        : "Tidak tersedia"}
                    </p>
                  </div>

                  <div>
                    <p className="text-zinc-500">Jarak Jalan Terdekat</p>
                    <p>
                      {selectedArea.roadDistance !== undefined
                        ? `${selectedArea.roadDistance.toFixed(
                            2
                          )} km - ${getAccessQuality(
                            selectedArea.roadDistance
                          )}`
                        : "Tidak tersedia"}
                    </p>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <p className="mb-2 text-zinc-500">Faktor Pendukung</p>
                  {reasons.positives.length > 0 ? (
                    <div className="space-y-1">
                      {reasons.positives.map((item, index) => (
                        <p key={index} className="text-sm text-emerald-300">
                          ✓ {item}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-400">
                      Belum ada faktor pendukung utama.
                    </p>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-zinc-500">Faktor Catatan</p>
                  {reasons.warnings.length > 0 ? (
                    <div className="space-y-1">
                      {reasons.warnings.map((item, index) => (
                        <p key={index} className="text-sm text-amber-300">
                          ⚠ {item}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-400">
                      Tidak ada catatan besar.
                    </p>
                  )}
                </div>

                <div className="border-t border-white/10 pt-4 space-y-4">
                  <div>
                    <p className="mb-2 text-zinc-500">
                      3 Rumah Sakit Terdekat
                    </p>
                    <div className="space-y-1">
                      {selectedArea.nearestHospitals?.map((item, index) => (
                        <p key={index} className="text-sm text-zinc-300">
                          {index + 1}. {item.name} (
                          {item.distance.toFixed(2)} km)
                        </p>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-zinc-500">
                      3 Puskesmas Terdekat
                    </p>
                    <div className="space-y-1">
                      {selectedArea.nearestPuskesmasList?.map(
                        (item, index) => (
                          <p key={index} className="text-sm text-zinc-300">
                            {index + 1}. {item.name} (
                            {item.distance.toFixed(2)} km)
                          </p>
                        )
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-zinc-500">
                      3 Pendidikan Terdekat
                    </p>
                    <div className="space-y-1">
                      {selectedArea.nearestEducationList?.map(
                        (item, index) => (
                          <p key={index} className="text-sm text-zinc-300">
                            {index + 1}. {item.name} (
                            {item.distance.toFixed(2)} km)
                          </p>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-400">
                Klik salah satu area pada peta untuk melihat detail rekomendasi.
              </p>
            )}
          </div>
        )}

        {activeTab === "filter" && (
          <>
            <div className="bg-white/5 border border-white/10 rounded-3xl p-5">
              <h2 className="text-lg font-semibold mb-4 text-emerald-400">
                Mode Analisis
              </h2>

              <select
                value={analysisMode}
                onChange={(e) => applyPreset(e.target.value)}
                className="w-full rounded-2xl border border-white/10 bg-zinc-900 px-4 py-3 text-sm text-white outline-none"
              >
                <option value="Umum">Umum</option>
                <option value="Keluarga">Keluarga</option>
                <option value="Developer">Developer</option>
                <option value="Investor">Investor</option>
                <option value="Custom">Custom</option>
              </select>

              <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                Pilih preset sesuai kebutuhan. Jika slider diubah manual, mode akan berubah menjadi Custom.
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-3xl p-5">
              <h2 className="text-lg font-semibold mb-4 text-emerald-400">
                Preferensi Rekomendasi
              </h2>

              {WEIGHT_ITEMS.map((item) => (
                <div key={item.key} className="mb-4">
                  <div className="flex justify-between text-sm mb-2">
                    <span>{item.label}</span>
                    <span className="text-emerald-400">
                      {weights[item.key]}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={weights[item.key]}
                    onChange={(e) =>
                      normalizeWeights(item.key, Number(e.target.value))
                    }
                    className="w-full accent-emerald-400"
                  />
                </div>
              ))}

              <div className="mt-4 pt-4 border-t border-white/10">
                <div className="font-semibold text-emerald-400">
                  Total Bobot: {totalWeight}%
                </div>

                <p className="text-xs text-zinc-500 mt-1">
                  Total bobot otomatis disesuaikan agar selalu 100%.
                </p>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-3xl p-5">
              <h2 className="text-lg font-semibold mb-4">Filter Kelas</h2>

              <div className="flex flex-col gap-3">
                {filterItems.map((item) => {
                  const isActive = activeClasses.includes(item.value);

                  return (
                    <button
                      key={item.value}
                      onClick={() => toggleClass(item.value)}
                      className={`flex items-center gap-3 p-3 rounded-2xl border transition-all duration-300 text-left ${
                        isActive
                          ? "border-emerald-400 bg-emerald-400/10"
                          : "border-white/10 bg-white/5 opacity-60"
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full ${item.color}`} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </motion.aside>
  );
}
