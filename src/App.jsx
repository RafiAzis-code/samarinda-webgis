import { useState } from "react";
import Sidebar from "./components/Sidebar";
import MapView from "./components/MapView";

export default function App() {
  const [activeClasses, setActiveClasses] = useState([1, 2, 3, 4]);
  const [selectedArea, setSelectedArea] = useState(null);
  const [statsData, setStatsData] = useState([]);
  const [topAreas, setTopAreas] = useState([]);
  const [weights, setWeights] = useState({
    suitability: 40,
    road: 20,
    hospital: 15,
    puskesmas: 15,
    education: 10,
  });
  const [analysisMode, setAnalysisMode] = useState("Umum");
  const [selectedTopArea, setSelectedTopArea] = useState(null);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-950 text-white">
      <Sidebar
        activeClasses={activeClasses}
        setActiveClasses={setActiveClasses}
        selectedArea={selectedArea}
        statsData={statsData}
        topAreas={topAreas}
        setSelectedTopArea={setSelectedTopArea}
        weights={weights}
        setWeights={setWeights}
        analysisMode={analysisMode}
        setAnalysisMode={setAnalysisMode}
      />

      <div className="relative flex-1">
        <MapView
          activeClasses={activeClasses}
          selectedArea={selectedArea}
          setSelectedArea={setSelectedArea}
          setStatsData={setStatsData}
          topAreas={topAreas}
          setTopAreas={setTopAreas}
          selectedTopArea={selectedTopArea}
          weights={weights}
        />
      </div>
    </div>
  );
}
