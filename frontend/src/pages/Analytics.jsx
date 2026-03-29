import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { Briefcase, CheckCircle, Clock, Activity } from 'lucide-react';
import { API_BASE_URL } from '../config';

const API_URL = `${API_BASE_URL}/api`;

export default function Analytics() {
    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchJobs = async () => {
            try {
                const token = localStorage.getItem('token');
                const res = await axios.get(`${API_URL}/jobs`, {
                    headers: { 'x-auth-token': token }
                });
                setJobs(res.data);
            } catch (err) {
                console.error("Failed to fetch analytics data", err);
            } finally {
                setLoading(false);
            }
        };
        fetchJobs();
    }, []);

    // Derived Metrics
    const statusCounts = jobs.reduce((acc, job) => {
        acc[job.status] = (acc[job.status] || 0) + 1;
        return acc;
    }, { 'Draft': 0, 'Unassigned': 0, 'Assigned': 0, 'In-Progress': 0, 'Validation': 0, 'Completed': 0 });

    const pieData = [
        { name: 'Pending', value: statusCounts['Draft'] + statusCounts['Unassigned'], color: '#ef4444' },
        { name: 'Active', value: statusCounts['Assigned'] + statusCounts['In-Progress'], color: '#3b82f6' },
        { name: 'Review/Done', value: statusCounts['Validation'] + statusCounts['Completed'], color: '#10b981' }
    ].filter(d => d.value > 0);

    const priorityCounts = jobs.reduce((acc, job) => {
        const pLevel = `P${job.priority_level || 1}`;
        acc[pLevel] = (acc[pLevel] || 0) + 1;
        return acc;
    }, {});

    const barData = Object.keys(priorityCounts).map(k => ({
        priority: k,
        jobs: priorityCounts[k]
    })).sort((a,b) => a.priority.localeCompare(b.priority));

    if (loading) {
        return <div className="p-8 text-white flex justify-center items-center h-full">Loading Analytics Engine...</div>;
    }

    return (
        <div className="flex-1 overflow-y-auto bg-slate-900 p-8 h-full">
            <div className="max-w-7xl mx-auto space-y-8">
                
                {/* Header */}
                <div>
                    <h1 className="text-3xl font-black text-white flex items-center gap-3 tracking-tight">
                        <Activity className="text-indigo-500" size={32} />
                        Mission Analytics
                    </h1>
                    <p className="text-slate-400 mt-2">Real-time telemetry and operational throughput.</p>
                </div>

                {/* Scorecards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-lg flex items-center gap-4">
                        <div className="bg-blue-500/20 p-3 rounded-xl"><Briefcase className="text-blue-500" size={24} /></div>
                        <div>
                            <p className="text-slate-400 text-sm font-semibold uppercase tracking-wider">Total Nodes</p>
                            <p className="text-3xl font-bold text-white leading-none mt-1">{jobs.length}</p>
                        </div>
                    </div>
                    <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-lg flex items-center gap-4">
                        <div className="bg-emerald-500/20 p-3 rounded-xl"><CheckCircle className="text-emerald-500" size={24} /></div>
                        <div>
                            <p className="text-slate-400 text-sm font-semibold uppercase tracking-wider">Completed</p>
                            <p className="text-3xl font-bold text-white leading-none mt-1">{statusCounts['Completed']}</p>
                        </div>
                    </div>
                    <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-lg flex items-center gap-4">
                        <div className="bg-amber-500/20 p-3 rounded-xl"><Clock className="text-amber-500" size={24} /></div>
                        <div>
                            <p className="text-slate-400 text-sm font-semibold uppercase tracking-wider">In Progress</p>
                            <p className="text-3xl font-bold text-white leading-none mt-1">{statusCounts['In-Progress'] + statusCounts['Assigned']}</p>
                        </div>
                    </div>
                    <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-lg flex items-center gap-4">
                        <div className="bg-red-500/20 p-3 rounded-xl"><Activity className="text-red-500" size={24} /></div>
                        <div>
                            <p className="text-slate-400 text-sm font-semibold uppercase tracking-wider">Unassigned</p>
                            <p className="text-3xl font-bold text-white leading-none mt-1">{statusCounts['Unassigned']}</p>
                        </div>
                    </div>
                </div>

                {/* Charts Area */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Status Overview Pie Chart */}
                    <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-lg flex flex-col items-center">
                        <h2 className="text-lg font-bold text-white mb-6 w-full text-center">Lifecycle Overview</h2>
                        <div className="h-72 w-full">
                            {pieData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={pieData}
                                            innerRadius={70}
                                            outerRadius={100}
                                            paddingAngle={5}
                                            dataKey="value"
                                            stroke="none"
                                        >
                                            {pieData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip 
                                            contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', borderRadius: '8px', color: '#fff' }}
                                            itemStyle={{ color: '#fff' }}
                                        />
                                        <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                    </PieChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="flex h-full items-center justify-center text-slate-500 italic">No job data available</div>
                            )}
                        </div>
                    </div>

                    {/* Priority Bar Chart */}
                    <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-lg flex flex-col items-center">
                        <h2 className="text-lg font-bold text-white mb-6 w-full text-center">Priority Distribution</h2>
                        <div className="h-72 w-full">
                            {barData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={barData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                                        <XAxis dataKey="priority" stroke="#94a3b8" tick={{ fill: '#94a3b8' }} />
                                        <YAxis stroke="#94a3b8" tick={{ fill: '#94a3b8' }} allowDecimals={false} />
                                        <Tooltip 
                                            cursor={{ fill: '#334155', opacity: 0.4 }}
                                            contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', borderRadius: '8px', color: '#fff' }}
                                        />
                                        <Bar dataKey="jobs" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={60} />
                                    </BarChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="flex h-full items-center justify-center text-slate-500 italic">No priority metrics recorded</div>
                            )}
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
}
