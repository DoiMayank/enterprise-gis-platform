import { create } from 'zustand';

const useMapStore = create((set) => ({
    viewState: {
        longitude: -74.006,
        latitude: 40.7128,
        zoom: 12
    },
    setViewState: (newViewState) => set(() => ({ viewState: newViewState })),
}));

export default useMapStore;
