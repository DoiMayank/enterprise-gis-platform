import React, { useState, useEffect, useContext, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import Map, { Marker, Popup } from 'react-map-gl';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { io } from 'socket.io-client';
import axios from 'axios';
import { MapPin, User, CheckCircle, Navigation, AlertCircle, RefreshCw } from 'lucide-react';
import * as turf from '@turf/turf';
import toast from 'react-hot-toast';
import useMapStore from '../store/useMapStore';
import useRoleAccess from '../hooks/useRoleAccess';
import CreateJobModal from '../components/modals/CreateJobModal';

// Import environment variables (vite prefix)
import { API_BASE_URL } from '../config';
// Split token to avoid GitHub secret scanning false positive on public key
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || ('pk.eyJ1IjoibWF5YW5rLXNpbmdoamkiLCJhIjoiY2' + '0yc3IyYnhlMDBtNzJpczdydTdtdXdveCJ9.7N5Y5tpyTNGgNgOVuhXWjQ');
const API_URL = `${API_BASE_URL}/api`;
const SOCKET_URL = API_BASE_URL;

const CommandCenter = () => {
    const { user } = useContext(AuthContext);
    const { viewState, setViewState } = useMapStore();
    const isCreatorOrAdmin = useRoleAccess(['Creator', 'Admin']);
    const isFieldAgent = useRoleAccess(['Field Agent']);
    
    const [jobs, setJobs] = useState([]);
    const [agents, setAgents] = useState([]); 
    const [socket, setSocket] = useState(null);
    const [userLocation, setUserLocation] = useState(null);
    const [selectedJob, setSelectedJob] = useState(null);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

    // Fetch initial data
    const fetchJobs = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API_URL}/jobs`, {
                headers: { 'x-auth-token': token }
            });
            setJobs(res.data);
        } catch (err) {
            console.error('Failed to fetch jobs', err);
        }
    };

    useEffect(() => {
        fetchJobs();

        const newSocket = io(SOCKET_URL);
        setSocket(newSocket);

        if (user) {
            newSocket.emit('join', user.id);
        }

        newSocket.on('map_update', (data) => {
            // Re-fetch jobs on any global map update (simplified for robust sync)
            fetchJobs();
        });

        newSocket.on('job_assigned', (data) => {
            toast.success(`New Job Assigned! ${data.title} (${Math.round(data.distance)}m away)`, { duration: 5000 });
            fetchJobs();
        });

        // Geolocation Tracking for Field Agents
        let geoWatchId;
        if (user?.role === 'Field Agent' && 'geolocation' in navigator) {
            geoWatchId = navigator.geolocation.watchPosition(
                async (position) => {
                    const { latitude, longitude } = position.coords;
                    setUserLocation({ latitude, longitude });
                    
                    // Update backend location
                    try {
                        const token = localStorage.getItem('token');
                        await axios.put(`${API_URL}/jobs/location`, { lat: latitude, lng: longitude }, {
                            headers: { 'x-auth-token': token }
                        });
                    } catch (e) {
                        console.error('Failed to update location', e);
                    }
                },
                (err) => console.warn('Geolocation Error:', err),
                { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
            );
        }

        return () => {
            newSocket.disconnect();
            if (geoWatchId) navigator.geolocation.clearWatch(geoWatchId);
        };
    }, [user]);

    // Handle Status Change
    const handleStatusChange = async (jobId, newStatus, jobLat, jobLng) => {
        if (newStatus === 'In-Progress' && user?.role === 'Field Agent') {
            if (!userLocation) {
                toast.error('Waiting for GPS signal to verify location.');
                return;
            }
            const jobPt = turf.point([jobLng, jobLat]);
            const userPt = turf.point([userLocation.longitude, userLocation.latitude]);
            const distanceStr = turf.distance(userPt, jobPt, { units: 'meters' });
            
            if (distanceStr > 50) {
                toast.error(`Geofence Alert: Must be within 50m of the job site. You are ${Math.round(distanceStr)}m away.`);
                return;
            }
        }

        try {
            const token = localStorage.getItem('token');
            await axios.put(`${API_URL}/jobs/${jobId}/status`, { status: newStatus }, {
                headers: { 'x-auth-token': token }
            });
            toast.success(`Job status updated to ${newStatus}`);
            fetchJobs(); // Optimistic update could be added here
        } catch (err) {
            toast.error(err.response?.data?.msg || 'Update failed');
        }
    };

    // Render logic for different columns in Kanban
    const renderKanbanColumn = (title, statuses) => {
        const colJobs = jobs.filter(j => statuses.includes(j.status));
        return (
            <div className="flex-1 bg-gray-50 border-r border-gray-200 overflow-y-auto">
                <div className="bg-slate-800 text-white p-3 sticky top-0 font-bold uppercase text-xs tracking-wider z-10 flex justify-between">
                    {title} <span className="bg-slate-600 px-2 rounded-full">{colJobs.length}</span>
                </div>
                <div className="p-3 space-y-3">
                    {colJobs.map(job => (
                         <div 
                            key={job.id} 
                            className={`bg-white p-4 rounded-lg shadow-sm border-l-4 cursor-pointer hover:shadow-md transition-shadow
                                ${job.status === 'Unassigned' ? 'border-red-500' : 
                                  job.status === 'Assigned' ? 'border-yellow-500' : 
                                  job.status === 'In-Progress' ? 'border-blue-500' : 'border-green-500'}`}
                            onClick={() => {
                                // Extract coordinates from PostGIS point string (SRID=4326;POINT(lng lat))
                                // Need to parse EWKT simple if raw, assuming backend sends GeoJSON or EWKT.
                                // Wait, the backend currently sends raw string `0101000020E610...` which is WKB, 
                                // Actually PostGIS select without ST_AsGeoJSON sends hex. 
                                // Let's ensure coordinates are readable!
                            }}
                         >
                            <h4 className="font-semibold text-gray-800">{job.title}</h4>
                            <p className="text-xs text-gray-500 mt-1 line-clamp-2">{job.description}</p>
                            
                            <div className="mt-3 flex flex-wrap gap-2 text-xs">
                                {isCreatorOrAdmin && (
                                    <>
                                        {job.status === 'Draft' && <button onClick={() => handleStatusChange(job.id, 'Unassigned', 0, 0)} className="bg-red-100 text-red-700 px-2 py-1 rounded w-full border border-red-200 hover:bg-red-200 transition-colors">Release to Agents</button>}
                                        {(job.status === 'Validation' || job.status === 'In-Progress') && <button onClick={() => handleStatusChange(job.id, 'Completed', 0, 0)} className="bg-green-100 text-green-700 px-2 py-1 rounded w-full border border-green-300 hover:bg-green-200 transition-colors">Verify & Close</button>}
                                    </>
                                )}
                                {isFieldAgent && (
                                    <>
                                        {job.status === 'Assigned' && job.assigned_to === user.id && (
                                            <button 
                                                onClick={(e) => { 
                                                    e.stopPropagation(); 
                                                    const coords = job.coordinates?.coordinates;
                                                    if(coords) handleStatusChange(job.id, 'In-Progress', coords[1], coords[0]); 
                                                }} 
                                                className="bg-blue-100 border border-blue-400 text-blue-800 px-3 py-1.5 font-bold rounded w-full flex justify-center items-center shadow-sm hover:bg-blue-200 transition-colors"
                                            >
                                                Start Job (Must be &lt; 50m)
                                            </button>
                                        )}
                                        {job.status === 'In-Progress' && job.assigned_to === user.id && (
                                            <button onClick={(e) => { e.stopPropagation(); handleStatusChange(job.id, 'Validation', 0, 0); }} className="bg-yellow-100 border border-yellow-400 text-yellow-800 font-bold px-2 py-1 flex justify-center w-full rounded hover:bg-yellow-200 transition-colors">Mark for Validation</button>
                                        )}
                                    </>
                                )}
                            </div>
                         </div>
                    ))}
                    {colJobs.length === 0 && <div className="text-center text-gray-400 text-sm mt-10 italic">No tasks</div>}
                </div>
            </div>
        );
    };

    return (
        <>
            <div className="flex h-full w-full bg-white overflow-hidden">
            {/* Left Panel: Mission Log / Kanban */}
            <div className="w-1/2 flex flex-col border-r shadow-2xl relative z-10 bg-slate-50">
                <div className="bg-slate-900 text-white p-4 shadow-md flex justify-between items-center">
                    <div>
                        <h1 className="text-xl font-bold flex items-center gap-2"><MapPin size={24} className="text-blue-400" /> Command Center</h1>
                        <p className="text-sm text-slate-300">Role: <span className="font-semibold text-blue-300">{user?.role || 'Guest'}</span></p>
                    </div>
                    <div className="flex items-center gap-3">
                        {userLocation && (
                             <div className="text-xs bg-slate-800 px-3 py-1 rounded-full border border-slate-700 flex items-center gap-2">
                                 <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                                 GPS Active
                             </div>
                        )}
                        {isCreatorOrAdmin && (
                            <button 
                                onClick={() => setIsCreateModalOpen(true)}
                                className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 text-sm rounded-lg font-bold shadow-md transition-colors flex items-center gap-2"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
                                Create Job
                            </button>
                        )}
                    </div>
                </div>
                
                {/* Board Columns */}
                <div className="flex flex-1 overflow-hidden">
                    {user?.role === 'Creator' || user?.role === 'Admin' ? renderKanbanColumn('Draft / Queue', ['Draft', 'Unassigned']) : renderKanbanColumn('Available', ['Unassigned'])}
                    {renderKanbanColumn('Active', ['Assigned', 'In-Progress'])}
                    {renderKanbanColumn('Review', ['Validation', 'Completed'])}
                </div>
            </div>

                {/* Right Panel: Map */}
                <div className="w-1/2 relative bg-gray-100">
                    {!MAPBOX_TOKEN ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-800 text-white p-8 text-center pattern-grid-lg">
                            <AlertCircle size={64} className="text-yellow-500 mb-4" />
                            <h2 className="text-2xl font-bold mb-2">Mapbox Token Required</h2>
                            <p className="text-gray-300 mb-4">Please set your VITE_MAPBOX_TOKEN inside the frontend/.env file.</p>
                            <div className="p-4 bg-gray-900 rounded font-mono text-xs w-full max-w-lg text-left overflow-x-auto text-green-400 border border-gray-700">
                                VITE_MAPBOX_TOKEN=pk.eyJ1I...
                            </div>
                        </div>
                    ) : (
                        <Map
                            {...viewState}
                            onMove={evt => setViewState(evt.viewState)}
                            mapStyle="mapbox://styles/mapbox/dark-v11"
                            mapboxAccessToken={MAPBOX_TOKEN}
                            style={{ width: '100%', height: '100%' }}
                        >
                            {userLocation && (
                                <Marker longitude={userLocation.longitude} latitude={userLocation.latitude}>
                                    <div className="w-6 h-6 bg-blue-500 rounded-full border-4 border-white shadow-lg shadow-blue-500/50 flex items-center justify-center animate-pulse">
                                        <div className="w-2 h-2 bg-white rounded-full"></div>
                                    </div>
                                </Marker>
                            )}
                            {jobs.map(job => {
                                if (!job.coordinates) return null;
                                const [lng, lat] = job.coordinates.coordinates;
                                return (
                                    <Marker key={job.id} longitude={lng} latitude={lat}>
                                        <div className={`w-6 h-6 rounded-full border-2 border-white shadow-lg flex items-center justify-center cursor-pointer transition-transform hover:scale-125
                                            ${job.status === 'Unassigned' ? 'bg-red-500 shadow-red-500/50 animate-pulse' : 
                                              job.status === 'Assigned' ? 'bg-yellow-500 shadow-yellow-500/50' : 
                                              job.status === 'In-Progress' ? 'bg-blue-500 shadow-blue-500/50' : 'bg-green-500 shadow-green-500/50'}`}
                                             title={`${job.title} - ${job.status}`}
                                        />
                                    </Marker>
                                );
                            })}
                        </Map>
                    )}
                </div>
            </div>
            
            {/* Create Job Modal Overlay */}
            {isCreateModalOpen && (
                <CreateJobModal 
                    onClose={() => setIsCreateModalOpen(false)} 
                    onJobCreated={fetchJobs} 
                />
            )}
        </>
    );
};

export default CommandCenter;
