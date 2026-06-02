import { useState } from "react";
import Sidebar from "./components/Sidebar";
import MapView from "./components/MapView";

export default function App() {
  const [activeClasses, setActiveClasses] = useState([1, 2, 3, 4]);
  const [selectedArea, setSelectedArea] = useState(null);
  const [statsData, setStatsData] = useState([]);
  const [topAreas, setTopAreas] = useState([]);
  const [weights, setWeights] = useState({
  suitability: 60,
  hospital: 15,
  puskesmas: 15,
  education: 10,
});
  const [selectedTopArea, setSelectedTopArea] = useState(null);


  return (
    <div className="h-screen w-screen bg-zinc-950 text-white flex overflow-hidden">

<Sidebar
  activeClasses={activeClasses}
  setActiveClasses={setActiveClasses}
  selectedArea={selectedArea}
  statsData={statsData}
  topAreas={topAreas}
  setSelectedTopArea={setSelectedTopArea}
  weights={weights}
  setWeights={setWeights}
/>

      <div className="flex-1 relative">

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