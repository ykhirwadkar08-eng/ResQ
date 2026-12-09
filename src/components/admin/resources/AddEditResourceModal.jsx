import { useState } from 'react';
import { Plus, Save, X } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '../../../utils/mapHelpers';

const CATEGORY_KEYS = Object.keys(RESOURCE_CATEGORIES);

function generateResourceCode(category) {
  const prefix =
    category
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'RES';
  return `${prefix}-${Math.floor(100 + Math.random() * 900)}`;
}

export default function AddEditResourceModal({
  initialResource = null,
  onClose,
  onSave,
}) {
  const isEdit = Boolean(initialResource);
  const initialCat = initialResource?.category || CATEGORY_KEYS[0];
  const isKnownCat = CATEGORY_KEYS.includes(initialCat);

  const [name, setName] = useState(initialResource?.name || '');
  const [resourceCode, setResourceCode] = useState(
    initialResource?.resourceCode || generateResourceCode(initialCat),
  );
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [categorySelect, setCategorySelect] = useState(
    isKnownCat ? initialCat : '__custom__',
  );
  const [customCategory, setCustomCategory] = useState(isKnownCat ? '' : initialCat);
  const [type, setType] = useState(
    initialResource?.type || RESOURCE_CATEGORIES[CATEGORY_KEYS[0]][0],
  );
  const [customType, setCustomType] = useState('');
  const [description, setDescription] = useState(initialResource?.description || '');
  const [quantity, setQuantity] = useState(String(initialResource?.quantity || 1));
  const [status, setStatus] = useState(initialResource?.status || 'Available');
  const [location, setLocation] = useState(initialResource?.location || '');
  const [lat, setLat] = useState(String(initialResource?.lat ?? 18.5204));
  const [lng, setLng] = useState(String(initialResource?.lng ?? 73.8567));
  const [contact, setContact] = useState(initialResource?.contact || '');

  // Vehicle & Human Resource specific metadata fields
  const [vehicleCode, setVehicleCode] = useState(
    initialResource?.metadata?.vehicleCode || '',
  );
  const [equipment, setEquipment] = useState(initialResource?.metadata?.equipment || '');
  const [skillsText, setSkillsText] = useState(
    Array.isArray(initialResource?.metadata?.skills)
      ? initialResource.metadata.skills.join(', ')
      : '',
  );
  const [certificationsText, setCertificationsText] = useState(
    Array.isArray(initialResource?.metadata?.certifications)
      ? initialResource.metadata.certifications.join(', ')
      : '',
  );
  const [notes, setNotes] = useState(initialResource?.metadata?.notes || '');

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveCategory =
    categorySelect === '__custom__' ? customCategory.trim() : categorySelect;
  const availableTypes = RESOURCE_CATEGORIES[categorySelect] || [];
  const isHuman = effectiveCategory.toLowerCase().includes('human');

  const handleCategoryChange = (nextCat) => {
    setCategorySelect(nextCat);
    if (nextCat !== '__custom__' && RESOURCE_CATEGORIES[nextCat]) {
      setType(RESOURCE_CATEGORIES[nextCat][0]);
      if (!isEdit && !codeManuallyEdited) {
        setResourceCode(generateResourceCode(nextCat));
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const effectiveType = (type === '__custom__' ? customType : type).trim();
    if (!name.trim()) {
      setError('Resource name cannot be empty.');
      return;
    }
    if (!effectiveCategory || !effectiveType) {
      setError('Resource category and type are required.');
      return;
    }
    if (!location.trim()) {
      setError('Location is required.');
      return;
    }
    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Quantity must be a positive number.');
      return;
    }

    const metadata = {
      ...(vehicleCode.trim() ? { vehicleCode: vehicleCode.trim() } : {}),
      ...(equipment.trim() ? { equipment: equipment.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(skillsText.trim()
        ? {
            skills: skillsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {}),
      ...(certificationsText.trim()
        ? {
            certifications: certificationsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {}),
    };

    setSaving(true);
    try {
      await onSave({
        resourceCode: resourceCode.trim(),
        name: name.trim(),
        category: effectiveCategory,
        type: effectiveType,
        description: description.trim(),
        quantity: Math.floor(qtyNum),
        status,
        location: location.trim(),
        lat: Number(lat),
        lng: Number(lng),
        contact: contact.trim() || null,
        metadata,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save resource.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/70 bg-[#0b1630] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            {isEdit ? <Save className="h-4 w-4 text-blue-400" /> : <Plus className="h-4 w-4 text-blue-400" />}
            {isEdit ? `Edit Resource (${initialResource.resourceCode})` : 'Add Emergency Resource'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-300">Resource Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Koregaon ALS Ambulance 04"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Resource ID</label>
              <input
                type="text"
                disabled={isEdit}
                value={resourceCode}
                onChange={(e) => {
                  setCodeManuallyEdited(true);
                  setResourceCode(e.target.value.toUpperCase());
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Resource Category *</label>
              <select
                value={categorySelect}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                {CATEGORY_KEYS.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
                <option value="__custom__">+ Custom Category</option>
              </select>
              {categorySelect === '__custom__' && (
                <input
                  type="text"
                  required
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter custom category name"
                  className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              )}
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">Resource Type *</label>
              {availableTypes.length > 0 ? (
                <select
                  value={availableTypes.includes(type) ? type : '__custom__'}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {availableTypes.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                  <option value="__custom__">+ Custom Type</option>
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={type === '__custom__' ? customType : type}
                  onChange={(e) => setType(e.target.value)}
                  placeholder="Enter resource type"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              )}
              {type === '__custom__' && (
                <input
                  type="text"
                  required
                  value={customType}
                  onChange={(e) => setCustomType(e.target.value)}
                  placeholder="Enter custom type"
                  className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Operational Status</label>
              <select
                disabled={isEdit}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
              >
                <option value="Available">Available</option>
                <option value="Reserved">Reserved</option>
                <option value="Unavailable">Unavailable</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Contact Info</label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="+91 20..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-300">Location / Base *</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Shivajinagar Depot, Pune"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Latitude *</label>
              <input
                type="number"
                step="0.0001"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Longitude *</label>
              <input
                type="number"
                step="0.0001"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
          </div>

          {/* Conditional Vehicle vs Human Resource details */}
          {isHuman ? (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Skills (comma separated)
                </label>
                <input
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="Triage, CPR, Swiftwater"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Certifications
                </label>
                <input
                  type="text"
                  value={certificationsText}
                  onChange={(e) => setCertificationsText(e.target.value)}
                  placeholder="NDMA BLS, Red Cross"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Vehicle Registration / Unit Code
                </label>
                <input
                  type="text"
                  value={vehicleCode}
                  onChange={(e) => setVehicleCode(e.target.value)}
                  placeholder="e.g., MH-12-EM-4012"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Equipment Details
                </label>
                <input
                  type="text"
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  placeholder="Ventilator, Foam Tank, Ladder..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block font-semibold text-slate-300">Description &amp; Notes</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Operational capabilities, staging instructions..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional notes (optional)"
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-red-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 font-semibold text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Register Resource'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
