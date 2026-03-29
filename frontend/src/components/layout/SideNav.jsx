import React, { useState, useContext } from 'react';
import { NavLink } from 'react-router-dom';
import { Map, Layers, BarChart3, Settings, Compass, Menu, LogOut } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';

export default function SideNav({ onOpenSettings }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { logout } = useContext(AuthContext);

  const navItems = [
    { name: 'Spatial Editor', path: '/map', icon: Compass },
    { name: 'Command Center', path: '/command-center', icon: Map },
    { name: 'Asset Directory', path: '/asset-management', icon: Layers },
    { name: 'Analytics', path: '/analytics', icon: BarChart3 }
  ];

  return (
    <div className={`${isCollapsed ? 'w-20' : 'w-64'} transition-all duration-300 bg-slate-900 h-screen border-r border-slate-800 text-slate-300 flex flex-col shadow-xl z-20`}>
       <div className={`p-6 border-b border-slate-800 flex items-center justify-between`}>
          <div className="flex items-center gap-2 overflow-hidden">
             <Map className="text-blue-500 flex-shrink-0" />
             {!isCollapsed && <span className="text-xl font-black text-white tracking-widest uppercase whitespace-nowrap">GIS Enterprise</span>}
          </div>
          <button onClick={() => setIsCollapsed(!isCollapsed)} className="text-slate-400 hover:text-white transition hidden md:block">
             <Menu size={20} />
          </button>
       </div>
       <nav className="flex-1 px-4 py-8 space-y-2 overflow-y-auto">
         {navItems.map(item => (
           <NavLink 
             key={item.name} 
             to={item.path}
             title={isCollapsed ? item.name : ""}
             className={({isActive}) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${isActive ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/50' : 'hover:bg-slate-800 hover:text-white'}`}
           >
             <item.icon size={20} className="flex-shrink-0" />
             {!isCollapsed && <span className="font-medium text-sm whitespace-nowrap">{item.name}</span>}
           </NavLink>
         ))}
       </nav>
       <div className="p-4 border-t border-slate-800 space-y-2">
         <button onClick={onOpenSettings} title={isCollapsed ? "Account & Settings" : ""} className={`flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-slate-800 w-full transition-all text-left ${isCollapsed ? 'justify-center' : ''}`}>
            <Settings size={20} className="flex-shrink-0" />
            {!isCollapsed && <span className="font-medium text-sm whitespace-nowrap">Account & Settings</span>}
         </button>
         <button onClick={logout} title={isCollapsed ? "Sign Out" : ""} className={`flex items-center gap-3 px-4 py-2 rounded-xl text-red-500 hover:bg-red-500/10 w-full transition-all text-left ${isCollapsed ? 'justify-center' : ''}`}>
            <LogOut size={20} className="flex-shrink-0" />
            {!isCollapsed && <span className="font-medium text-sm whitespace-nowrap">Sign Out</span>}
         </button>
       </div>
    </div>
  );
}
