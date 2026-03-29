import React, { useContext } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { X, Shield, Key, CreditCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function AccountSettings({ onClose }) {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    onClose();
    navigate('/login');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[100] flex justify-center items-center p-4">
       <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
          
          <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-800/40">
             <h2 className="text-xl font-bold text-white tracking-tight">Identity & Access</h2>
             <button onClick={onClose} className="text-slate-400 hover:text-white transition"><X size={24} /></button>
          </div>

          <div className="p-6 space-y-6">
             {/* Profile Summary */}
             <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-gradient-to-tr from-blue-700 to-blue-500 rounded-full flex items-center justify-center text-2xl font-bold text-white uppercase ring-4 ring-slate-800 shadow-inner">
                    {user?.username?.[0] || 'A'}
                </div>
                <div>
                   <h3 className="text-lg font-bold text-white">{user?.username}</h3>
                   <p className="text-sm text-slate-400">{user?.email}</p>
                </div>
             </div>

             {/* Dynamic License & Role Gating block */}
             <div className="bg-slate-800/80 rounded-xl p-4 flex items-start gap-3 border border-slate-700">
                <Shield className="text-blue-400 mt-1" size={20} />
                <div>
                   <h4 className="text-white font-semibold text-sm">Assigned Role: <span className="text-blue-400 uppercase tracking-wider">{user?.role}</span></h4>
                   <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {user?.role === 'Admin' ? 'Enterprise License: 14 / 50 seats used. Full access granted.' : 'Read-Only Environment License Active. Upgrade required for edit actions.'}
                   </p>
                </div>
             </div>

             {/* Options */}
             <div className="space-y-2">
                 <button className="flex items-center gap-3 text-sm text-slate-300 hover:text-white transition hover:bg-slate-800 w-full p-3 rounded-lg text-left">
                    <Key size={18} className="text-slate-500"/> Update Security Credentials
                 </button>
                 <button className="flex items-center gap-3 text-sm text-slate-300 hover:text-white transition hover:bg-slate-800 w-full p-3 rounded-lg text-left">
                    <CreditCard size={18} className="text-slate-500"/> Subscription & Invoices
                 </button>
             </div>
          </div>

          <div className="p-5 border-t border-slate-800 bg-slate-800/20 flex justify-between items-center">
             <button onClick={handleLogout} className="px-4 py-2 text-sm text-red-400 font-semibold hover:bg-slate-800 rounded-lg transition">Sign Out</button>
             <button onClick={onClose} className="px-6 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-500 shadow-md shadow-blue-900/50 transition">Done</button>
          </div>
       </div>
    </div>
  );
}
