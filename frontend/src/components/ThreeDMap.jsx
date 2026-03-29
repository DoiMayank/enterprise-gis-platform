import React, { useRef, useEffect } from 'react';
import Map from '@arcgis/core/Map';
import SceneView from '@arcgis/core/views/SceneView';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polygon from '@arcgis/core/geometry/Polygon';
import { parseCelestrakTles, getSatellitePositions } from '../utils/OrbitEngine';
import "@arcgis/core/assets/esri/themes/light/main.css";

export default function ThreeDMap({ geometries, selectedId, onSelect, environmentLayers }) {
    const mapDiv = useRef(null);
    const viewRef = useRef(null);
    const graphicsLayerRef = useRef(null);
    const envLayerRef = useRef(null);
    const satLayerRef = useRef(null);

    useEffect(() => {
        if (!mapDiv.current) return;

        const graphicsLayer = new GraphicsLayer();
        const envLayer = new GraphicsLayer({ opacity: 0.6 });
        const satLayer = new GraphicsLayer({ elevationInfo: { mode: "absolute-height" } }); // Enable orbital altitudes
        
        graphicsLayerRef.current = graphicsLayer;
        envLayerRef.current = envLayer;
        satLayerRef.current = satLayer;

        const map = new Map({
            basemap: "satellite",
            ground: "world-elevation",
            layers: [envLayer, graphicsLayer, satLayer] // Satellites on extreme outer top
        });

        const view = new SceneView({
            container: mapDiv.current,
            map: map,
            camera: {
                position: { x: -0.09, y: 51.5, z: 20000 },
                tilt: 45
            }
        });

        viewRef.current = view;

        view.on("click", (event) => {
            view.hitTest(event).then((response) => {
                const results = response.results.filter(r => r.graphic.layer === graphicsLayer);
                if (results.length > 0) {
                    const graphic = results[0].graphic;
                    if (graphic && graphic.attributes && graphic.attributes.id) {
                        onSelect(graphic.attributes.id);
                    }
                }
            });
        });

        return () => {
            if (view) view.destroy();
        };
    }, []);

    // Update main asset graphics when geometries change
    useEffect(() => {
        if (!graphicsLayerRef.current) return;
        
        graphicsLayerRef.current.removeAll();
        
        geometries.forEach(geo => {
            const data = geo.geojson;
            let geometry;
            let symbol;
            
            const isSelected = geo.id === selectedId;
            const color = isSelected ? [245, 158, 11, 0.9] : [37, 99, 235, 0.8]; // Amber if selected, else Blue

            if (data.geometry.type === 'Point') {
                geometry = new Point({
                    longitude: data.geometry.coordinates[0],
                    latitude: data.geometry.coordinates[1]
                });
                symbol = {
                    type: "point-3d",
                    symbolLayers: [{
                        type: "object",
                        width: 100, height: 100, depth: 100,
                        resource: { primitive: "cylinder" },
                        material: { color: color }
                    }]
                };
            } else if (data.geometry.type === 'Polygon') {
                geometry = new Polygon({
                    rings: data.geometry.coordinates
                });
                symbol = {
                    type: "polygon-3d",
                    symbolLayers: [{
                        type: "extrude",
                        size: 50, // extrude height
                        material: { color: color }
                    }]
                };
            }
            
            if (geometry && symbol) {
                const graphic = new Graphic({
                    geometry,
                    symbol,
                    attributes: { id: geo.id, name: data.properties?.name || `Feature ${geo.id}` },
                    popupTemplate: {
                        title: "{name}",
                        content: `Asset ID: {id}<br>Type: ${data.geometry.type}`
                    }
                });
                graphicsLayerRef.current.add(graphic);
            }
        });
        
    }, [geometries, selectedId]);

    // Update Environmental overlays (Earthquakes, Fires, AQI, Flights)
    useEffect(() => {
        if (!envLayerRef.current) return;
        envLayerRef.current.removeAll();

        if (environmentLayers?.seismic) {
            environmentLayers.seismic.features.forEach(quake => {
                try {
                    const geom = new Point({
                        longitude: quake.geometry.coordinates[0],
                        latitude: quake.geometry.coordinates[1]
                    });
                    const sym = {
                        type: "point-3d",
                        symbolLayers: [{
                            type: "object",
                            width: 20000, height: Math.max(100, quake.properties.mag * 500), depth: 20000,
                            resource: { primitive: "sphere" },
                            material: { color: [239, 68, 68, 0.5] } 
                        }]
                    };
                    envLayerRef.current.add(new Graphic({ geometry: geom, symbol: sym, popupTemplate: { title: "Earthquake", content: `Mag: ${quake.properties.mag}` } }));
                } catch(e) { console.error("Seismic mapping crash:", e); }
            });
        }

        if (environmentLayers?.wildfires) {
            environmentLayers.wildfires.features.forEach(fire => {
                try {
                    const geom = new Point({ longitude: fire.geometry.coordinates[0], latitude: fire.geometry.coordinates[1] });
                    const sym = { type: "point-3d", symbolLayers: [{ type: "icon", resource: { primitive: "circle" }, material: { color: [239, 68, 68, 0.9] }, size: 5 }] };
                    envLayerRef.current.add(new Graphic({ geometry: geom, symbol: sym, popupTemplate: { title: "NASA Wildfire", content: `Thermal Anomaly Brightness: ${fire.properties.brightness}` } }));
                } catch(e) { console.error("Wildfire mapping crash:", e); }
            });
        }

        if (environmentLayers?.openaq) {
            environmentLayers.openaq.features.forEach(aq => {
                try {
                    const geom = new Point({ longitude: aq.geometry.coordinates[0], latitude: aq.geometry.coordinates[1] });
                    const color = aq.properties.value > 50 ? [239, 68, 68, 0.9] : [16, 185, 129, 0.9];
                    const sym = { type: "point-3d", symbolLayers: [{ type: "icon", resource: { primitive: "square" }, material: { color }, size: 6 }] };
                    envLayerRef.current.add(new Graphic({ geometry: geom, symbol: sym, popupTemplate: { title: "AQI Station", content: `${aq.properties.location}<br>PM2.5: ${aq.properties.value}` } }));
                } catch(e) { console.error("AQI mapping crash:", e); }
            });
        }

        if (environmentLayers?.gdacs) {
            environmentLayers.gdacs.features.forEach(d => {
                try {
                    const geom = new Point({ longitude: d.geometry.coordinates[0], latitude: d.geometry.coordinates[1] });
                    const sym = { type: "point-3d", symbolLayers: [{ type: "icon", resource: { primitive: "triangle" }, material: { color: [234, 88, 12, 0.9] }, size: 9 }] };
                    envLayerRef.current.add(new Graphic({ geometry: geom, symbol: sym, popupTemplate: { title: "GDACS Alert", content: `Active Disaster Event` } }));
                } catch(e) { console.error("GDACS mapping crash:", e); }
            });
        }

        if (environmentLayers?.flights?.states) {
            environmentLayers.flights.states.slice(0, 400).forEach(flight => {
                try {
                    if (!flight[5] || !flight[6]) return;
                    const geom = new Point({
                        longitude: flight[5], latitude: flight[6], z: flight[7] || 10000, spatialReference: { wkid: 4326 }
                    });
                    const heading = flight[10] || 0;
                    const sym = {
                        type: "point-3d",
                        symbolLayers: [{
                            type: "object",
                            resource: { primitive: "cone" }, 
                            height: 50000, 
                            width: 25000,
                            depth: 25000, // Explicitly defined missing depth required by cone primitives
                            heading: heading, 
                            tilt: 90, 
                            material: { color: [250, 204, 21, 1] }
                        }]
                    };
                    envLayerRef.current.add(new Graphic({ geometry: geom, symbol: sym, popupTemplate: { title: `Flight ${flight[1]}`, content: `Heading: ${heading}°<br>Alt: ${flight[7]} m` } }));
                } catch(e) { console.error("Aviation mapping crash:", e); }
            });
        }

    }, [environmentLayers]);

    // Track Live GPS/GNSS Satellites Orbits
    useEffect(() => {
        if (!satLayerRef.current) return;
        let orbitTimer = null;

        if (environmentLayers?.gnss && environmentLayers?.gnssData) {
            const updateOrbits = () => {
                satLayerRef.current.removeAll();
                const rawTles = parseCelestrakTles(environmentLayers.gnssData);
                const positions = getSatellitePositions(rawTles, new Date());
                
                positions.forEach(pos => {
                    const geom = new Point({
                        longitude: pos.lon, 
                        latitude: pos.lat, 
                        z: pos.alt, // 20,000+ km straight up!
                        spatialReference: { wkid: 4326 }
                    });
                    const sym = {
                        type: "point-3d",
                        symbolLayers: [{
                            type: "object",
                            width: 800000, height: 800000, depth: 800000, // Make visibly huge from Earth surface
                            resource: { primitive: "diamond" },
                            material: { color: [16, 185, 129, 0.9] } // Shiny Matrix Emerald Green
                        }]
                    };
                    satLayerRef.current.add(new Graphic({
                        geometry: geom, symbol: sym,
                        attributes: { name: pos.name },
                        popupTemplate: { title: "{name}", content: `Live Altitude: ${(pos.alt/1000).toFixed(0)} km<br>Telemetry Active` }
                    }));
                });
            };
            
            // Initial flash
            updateOrbits();
            // Recalculate celestial math every 2000ms
            orbitTimer = setInterval(updateOrbits, 2000);
        } else {
            satLayerRef.current.removeAll();
        }

        return () => clearInterval(orbitTimer);
    }, [environmentLayers?.gnss]);

    // Fly to selected feature
    useEffect(() => {
        if (selectedId && viewRef.current && graphicsLayerRef.current) {
            const feature = graphicsLayerRef.current.graphics.find(g => g.attributes.id === selectedId);
            if (feature && feature.geometry) {
                viewRef.current.goTo({
                    target: feature.geometry,
                    tilt: 60,
                    scale: 5000
                }, { duration: 1000 });
            }
        }
    }, [selectedId]);

    return <div ref={mapDiv} style={{ height: "100%", width: "100%" }} />;
}
