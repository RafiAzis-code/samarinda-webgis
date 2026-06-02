# 🏡 Samarinda Smart Settlement Recommendation System

## Deskripsi Proyek

Sistem ini merupakan WebGIS rekomendasi lokasi pemukiman Kota Samarinda yang dibangun menggunakan QGIS untuk analisis spasial dan React + Leaflet untuk visualisasi web.

Tujuan utama sistem adalah mengidentifikasi area yang paling sesuai untuk pengembangan kawasan pemukiman berdasarkan berbagai faktor spasial, lingkungan, dan aksesibilitas.

---

# Arsitektur Sistem

```text
Raw Data
↓
Reproject
↓
Clip Samarinda
↓
Terrain Analysis
↓
Distance Analysis
↓
Suitability Analysis
↓
Weighted Overlay
↓
Final Suitability
↓
Classification
↓
Polygon Conversion
↓
WebGIS
```

---

# Data yang Digunakan

## Data Dasar

* Batas Administrasi Samarinda
* DEM Nasional (DEMNAS)

## Data Infrastruktur

* Jalan
* Terminal
* Pelabuhan

## Data Fasilitas Publik

* Rumah Sakit
* Puskesmas
* Pendidikan
* Niaga
* SPBU
* Sarana Ibadah
* Pemerintahan

## Data Lingkungan

* Sungai
* Pertambangan
* Transportasi
* Landuse (versi lama)

## Data Pendukung

* Tutupan Lahan RBI (versi baru)

Catatan:

Tutupan lahan RBI terbaru saat ini digunakan sebagai layer informasi pada WebGIS dan belum digunakan dalam perhitungan utama model kesesuaian.

---

# Tahap 1 — Reproject

Semua data direproject ke sistem koordinat yang sama:

```text
EPSG:32750
WGS84 / UTM Zone 50S
```

Tujuan:

* Menyamakan sistem koordinat
* Menghindari pergeseran layer
* Memastikan perhitungan jarak akurat

Output:

```text
01_REPROJECTED
```

---

# Tahap 2 — Clip Data

Semua layer dipotong menggunakan batas administrasi Kota Samarinda.

Tool:

```text
Vector → Geoprocessing → Clip
```

Output:

```text
02_CLIPPED
```

---

# Tahap 3 — Terrain Analysis

Menggunakan DEM Nasional untuk menghasilkan:

### Hillshade

Visualisasi bentuk permukaan bumi.

### Slope

Kemiringan lereng yang digunakan sebagai parameter kesesuaian pemukiman.

Output:

```text
03_TERRAIN_ANALYSIS
```

---

# Tahap 4 — Buffer Analysis

Beberapa objek diberi buffer untuk merepresentasikan zona pengaruh.

Contoh:

* Sungai
* Jalan
* Tambang
* Transportasi

Output:

```text
06_BUFFER_ANALYSIS
```

---

# Tahap 5 — Distance Analysis

Menggunakan raster proximity untuk menghitung jarak terhadap berbagai fasilitas.

Layer yang dianalisis:

* Kesehatan
* Pendidikan
* Niaga
* Transportasi
* Jalan
* Sungai

Output:

```text
08_DISTANCE_ANALYSIS
```

Contoh:

```text
Kesehatan_Samarinda_Distance.tif
Pendidikan_Samarinda_Distance.tif
Niaga_Samarinda_Distance.tif
```

---

# Tahap 6 — Reclassify menjadi Suitability

Setiap raster jarak diubah menjadi raster kesesuaian.

## Skala Suitability

Semua parameter menggunakan skala:

| Nilai | Interpretasi  |
| ----: | ------------- |
|     1 | Sangat Rendah |
|     2 | Rendah        |
|     3 | Sedang        |
|     4 | Baik          |
|     5 | Sangat Baik   |

Output:

```text
09_SUITABILITY_ANALYSIS
```

Contoh:

```text
Jalan_Samarinda_Suitability.tif
Kesehatan_Samarinda_Suitability.tif
Pendidikan_Samarinda_Suitability.tif
Landuse_Samarinda_Suitability.tif
```

---

# Contoh Rumus Reclassify

## Terminal

```sql
("Terminal_Samarinda_Distance@1" >= 0 AND "Terminal_Samarinda_Distance@1" <= 100) * 5 +
("Terminal_Samarinda_Distance@1" > 100 AND "Terminal_Samarinda_Distance@1" <= 500) * 4 +
("Terminal_Samarinda_Distance@1" > 500 AND "Terminal_Samarinda_Distance@1" <= 1000) * 3 +
("Terminal_Samarinda_Distance@1" > 1000 AND "Terminal_Samarinda_Distance@1" <= 1500) * 2 +
("Terminal_Samarinda_Distance@1" > 1500) * 1
```

Konsep yang sama digunakan pada layer distance lainnya.

---

# Tahap 7 — Weighted Overlay

Metode yang digunakan:

## Weighted Linear Combination (WLC)

atau

## Multi Criteria Evaluation (MCE)

Rumus final:

```sql
(
("Slope_Samarinda_Suitability@1" * 0.25) +
("Jalan_Samarinda_Suitability@1" * 0.20) +
("Kesehatan_Samarinda_Suitability@1" * 0.10) +
("Pendidikan_Samarinda_Suitability@1" * 0.10) +
("Niaga_Samarinda_Suitability@1" * 0.10) +
("Transportasi_Samarinda_Suitability@1" * 0.10) +
("Negatif_Samarinda_Suitability@1" * 0.10) +
("Landuse_Samarinda_Suitability@1" * 0.05)
)
```

---

# Bobot Parameter

| Parameter    | Bobot |
| ------------ | ----- |
| Slope        | 25%   |
| Jalan        | 20%   |
| Kesehatan    | 10%   |
| Pendidikan   | 10%   |
| Niaga        | 10%   |
| Transportasi | 10%   |
| Negatif      | 10%   |
| Landuse      | 5%    |

Total:

```text
100%
```

---

# Tahap 8 — Continuous Suitability

Output weighted overlay:

```text
Final_Samarinda_Suitability.tif
```

Nilai aktual hasil project:

```text
Minimum ≈ 1.65
Maximum ≈ 4.70
```

Interpretasi:

* Semakin mendekati 5 → semakin sesuai
* Semakin mendekati 1 → semakin tidak sesuai

---

# Tahap 9 — Klasifikasi Akhir

Raster kontinu direklasifikasi menjadi 4 kelas.

| Kelas | Keterangan    |
| ----: | ------------- |
|     4 | Sangat Sesuai |
|     3 | Sesuai        |
|     2 | Sedang        |
|     1 | Tidak Sesuai  |

Output:

```text
Final_Samarinda_Classified.tif
```

Catatan:

Layer inilah yang digunakan sebagai layer utama pada WebGIS.

---

# Tahap 10 — Konversi Polygon

Proses:

```text
Final_Samarinda_Classified
↓
Polygonize
↓
Dissolve
↓
Final Polygon
```

Output:

```text
Final_Samarinda_Polygon.gpkg
Final_Samarinda_Dissolve.gpkg
```

---

# Tahap 11 — Export GeoJSON

Layer diekspor menjadi GeoJSON untuk kebutuhan WebGIS.

Contoh:

```text
final_samarinda_suitability.geojson
hospitals_samarinda.geojson
puskesmas_samarinda.geojson
education_facilities.geojson
landuse_samarinda.geojson
jalan_samarinda.geojson
sungai_samarinda.geojson
```

---

# Tahap 12 — WebGIS

## Teknologi

* React
* Vite
* Leaflet
* React Leaflet
* Turf.js
* Recharts
* Framer Motion
* jsPDF
* html2canvas

---

# Fitur WebGIS

### Peta Interaktif

* Kesesuaian Pemukiman
* Rumah Sakit
* Puskesmas
* Pendidikan
* Tutupan Lahan

### Dashboard Statistik

* Luas tiap kelas
* Persentase kelas
* Grafik distribusi

### Area Analysis

Saat polygon diklik:

* Skor rekomendasi
* Rumah sakit terdekat
* Puskesmas terdekat
* Pendidikan terdekat
* Jarak sungai
* Jarak jalan
* Informasi tutupan lahan

### Top Recommendation

Menampilkan area terbaik berdasarkan skor.

### PDF Report

Laporan otomatis berisi:

* Screenshot peta
* Informasi area
* Fasilitas terdekat
* Statistik
* Skor rekomendasi

---

# Pengembangan Selanjutnya

Versi berikutnya akan mengganti layer Landuse lama dengan:

```text
Tutupan Lahan RBI
```

yang terdiri dari:

* Permukiman
* Sawah
* Semak Belukar
* Tanah Kosong
* Perkebunan
* Tegalan
* Tanaman Campuran
* Rumput

agar model kesesuaian menjadi lebih realistis dan mudah dipertanggungjawabkan secara akademik.

---

# Pengembang

Sulthan Rafi Azis

Teknik Informatika

Peminatan Kecerdasan Buatan

WebGIS Rekomendasi Pemukiman Kota Samarinda

2026

