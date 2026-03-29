import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import SideNav from './SideNav';
import AccountSettings from '../modals/AccountSettings';

export default function DashboardShell() {
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    return (
        <div className="flex h-screen w-full bg-slate-100 overflow-hidden font-sans">
            <SideNav onOpenSettings={() => setIsSettingsOpen(true)} />
            
            <div className="flex-1 flex flex-col overflow-hidden relative">
                {/* Nested Routes render here via Outlet */}
                <Outlet />
            </div>

            {isSettingsOpen && (
                <AccountSettings onClose={() => setIsSettingsOpen(false)} />
            )}
        </div>
    );
}
