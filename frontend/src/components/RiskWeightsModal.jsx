import React from 'react';

export default function RiskWeightsModal({ weights, setWeights, onClose }) {
    return (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50">
            <div className="bg-white rounded-xl shadow-2xl p-6 w-96 transform transition-all scale-100">
                <div className="flex justify-between items-start mb-4">
                    <h3 className="text-xl font-bold text-slate-800">Risk Engine Configuration</h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-red-500 transition">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>
                
                <p className="text-sm text-slate-500 mb-6">Assign the maximum "Danger Score" (0-100) added to an asset if it falls within these environmental layers.</p>

                <div className="space-y-5">
                    <div>
                        <div className="flex justify-between text-sm font-bold text-slate-700 mb-1">
                            <span>USGS Earthquake Proximity</span>
                            <span className="text-indigo-600">+{weights.seismic}</span>
                        </div>
                        <input type="range" min="0" max="100" value={weights.seismic} onChange={e => setWeights({...weights, seismic: parseInt(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                    </div>

                    <div>
                        <div className="flex justify-between text-sm font-bold text-slate-700 mb-1">
                            <span>NOAA Severe Weather Alerts</span>
                            <span className="text-indigo-600">+{weights.noaa}</span>
                        </div>
                        <input type="range" min="0" max="100" value={weights.noaa} onChange={e => setWeights({...weights, noaa: parseInt(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                    </div>

                    <div>
                        <div className="flex justify-between text-sm font-bold text-slate-700 mb-1">
                            <span>GDACS Global Disasters</span>
                            <span className="text-indigo-600">+{weights.gdacs}</span>
                        </div>
                        <input type="range" min="0" max="100" value={weights.gdacs} onChange={e => setWeights({...weights, gdacs: parseInt(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                    </div>

                    <div>
                        <div className="flex justify-between text-sm font-bold text-slate-700 mb-1">
                            <span>Endangered Biodiversity Zone</span>
                            <span className="text-indigo-600">+{weights.bio}</span>
                        </div>
                        <input type="range" min="0" max="100" value={weights.bio} onChange={e => setWeights({...weights, bio: parseInt(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                    </div>

                    <div>
                        <div className="flex justify-between text-sm font-bold text-slate-700 mb-1">
                            <span>NOAA Flood Zone (Simulated)</span>
                            <span className="text-indigo-600">+{weights.flood}</span>
                        </div>
                        <input type="range" min="0" max="100" value={weights.flood} onChange={e => setWeights({...weights, flood: parseInt(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                    </div>

                    <div>
                        <div className="flex justify-between text-sm font-bold text-slate-700 mb-1">
                            <span>Custom Hazard Boundary</span>
                            <span className="text-indigo-600">+{weights.custom}</span>
                        </div>
                        <input type="range" min="0" max="100" value={weights.custom} onChange={e => setWeights({...weights, custom: parseInt(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                    </div>
                </div>
                
                <div className="mt-8">
                    <button onClick={onClose} className="w-full bg-indigo-600 text-white font-bold py-2 rounded-lg hover:bg-indigo-700 transition">Save & Apply Parameters</button>
                </div>
            </div>
        </div>
    );
}
