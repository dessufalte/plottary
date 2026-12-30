"use client";

// Nilainya datang dari induk; komponen ini tidak menyimpan salinannya sendiri.
export default function RoleTabs({ value, onChange }) {
  const role = value ?? "buyer";

  return (
    <div className="relative w-full rounded-full bg-gray-200 p-1">
      <span
        className={`absolute bottom-1 top-1 w-1/2 rounded-full bg-white shadow transition-transform duration-200 ${
          role === "buyer" ? "translate-x-0" : "translate-x-full"
        }`}
        aria-hidden
      />
      <div role="tablist" aria-label="Pilih peran" className="relative grid grid-cols-2 text-sm font-medium">
        {[
          ["buyer", "Pembeli"],
          ["vendor", "Vendor"],
        ].map(([nilai, label]) => (
          <button
            key={nilai}
            type="button"
            role="tab"
            aria-selected={role === nilai}
            onClick={() => onChange?.(nilai)}
            className={`z-10 rounded-full py-2 text-center ${role === nilai ? "text-gray-900" : "text-gray-600"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
