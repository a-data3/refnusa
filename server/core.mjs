// Shared by the route table and every handler module.
export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export function requireLoaded(db, dataset) {
  const d = db.prepare('SELECT status, note FROM datasets WHERE dataset = ?').get(dataset);
  if (!d || d.status === 'not_loaded') throw new ApiError(404, 'dataset_not_loaded', `${dataset}: not loaded yet. ${d ? d.note : ''}`.trim());
  return d;
}
