export type HotspotId =
  | 'bookshelf-left'
  | 'bookshelf-right'
  | 'statspaper'
  | 'cat'
  | 'couch'
  | 'globe'
  | 'notebook'
  | 'trash'
  | 'window';

export type HotspotDef = {
  id: HotspotId;
  label: string;
  top: number;
  left: number;
  width: number;
  height: number;
};

export const HOTSPOTS: HotspotDef[] = [
  { id: 'bookshelf-left', label: 'Add Book', top: 15, left: 9, width: 13.7, height: 38.5 },
  { id: 'bookshelf-right', label: 'Collection', top: 14, left: 79.3, width: 13.2, height: 49 },
  { id: 'window', label: 'Relax', top: 9, left: 30, width: 39.5, height: 41 },
  { id: 'statspaper', label: 'Stats', top: 34.2, left: 23, width: 1.6, height: 7.5 },
  { id: 'cat', label: 'Surprise', top: 80, left: 10, width: 19, height: 15.5 },
  { id: 'couch', label: 'Reading', top: 78, left: 40, width: 15, height: 15.5 },
  { id: 'globe', label: 'Discover', top: 1, left: 10.6, width: 9.25, height: 15 },
  { id: 'notebook', label: 'Notes', top: 52, left: 48, width: 10.5, height: 5 },
  { id: 'trash', label: 'Dropped', top: 71, left: 55, width: 4.8, height: 10 },
]
