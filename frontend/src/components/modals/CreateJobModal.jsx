import React, { useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { X, MapPin } from 'lucide-react';
import { API_BASE_URL } from '../../config';

const API_URL = `${API_BASE_URL}/api`;

export default function CreateJobModal({ onClose, onJobCreated }) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [lat, setLat] = useState('');
    const [lng, setLng] = useState('');
    const [priority, setPriority] = useState(1);
    const [requirements, setRequirements] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title || !lat || !lng) return toast.error('Title and coordinates are required.');

        const reqArray = requirements.split(',').map(r => r.trim()).filter(r => r);

        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API_URL}/jobs`, {
                title,
                description,
                lat: parseFloat(lat),
                lng: parseFloat(lng),
                priority_level: priority,
                requirements: reqArray
            }, {
                headers: { 'x-auth-token': token }
            });
            toast.success('Job Node Successfully Dispatched!');
            onJobCreated();
            onClose();
        } catch (err) {
            toast.error(err.response?.data?.msg || 'Failed to create Job.');
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[100] flex justify-center items-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-800/40">
                    <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                        <MapPin className="text-emerald-400" /> Dispatch New Job
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition"><X size={24} /></button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
                    <div>
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Job Title</label>
                        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition" placeholder="e.g. Pipeline Maintenance" />
                    </div>

                    <div>
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Description</label>
                        <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-lg min-h-24 focus:ring-2 focus:ring-emerald-500 outline-none transition" placeholder="Provide operational context..." />
                    </div>

                    <div className="flex gap-4">
                        <div className="flex-1">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Latitude</label>
                            <input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} required className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition" placeholder="e.g. 40.7128" />
                        </div>
                        <div className="flex-1">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Longitude</label>
                            <input type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} required className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition" placeholder="e.g. -74.0060" />
                        </div>
                    </div>

                    <div className="flex gap-4">
                        <div className="flex-1">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Priority Level</label>
                            <select value={priority} onChange={(e) => setPriority(parseInt(e.target.value))} className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition">
                                <option value={1}>1 - Low</option>
                                <option value={2}>2 - Medium</option>
                                <option value={3}>3 - High</option>
                                <option value={4}>4 - Critical</option>
                            </select>
                        </div>
                        <div className="flex-2 w-2/3">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Requirements (Comma separated)</label>
                            <input type="text" value={requirements} onChange={(e) => setRequirements(e.target.value)} className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition" placeholder="e.g. Welding, Heavy Lifting" />
                        </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-800 flex justify-end gap-3">
                        <button type="button" onClick={onClose} className="px-5 py-2 text-slate-300 font-medium hover:bg-slate-800 rounded-lg transition">Cancel</button>
                        <button type="submit" className="px-6 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-500 shadow-md shadow-emerald-900/50 transition">Publish Job Node</button>
                    </div>
                </form>
            </div>
        </div>
    );
}
