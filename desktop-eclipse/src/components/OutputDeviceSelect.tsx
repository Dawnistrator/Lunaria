import type { AudioDeviceInfo } from "@/types/eclipse";

interface OutputDeviceSelectProps {
  devices: AudioDeviceInfo[];
  preferredDeviceId: string | null;
  disabled: boolean;
  onChange: (deviceId: string | null) => void;
}

export function OutputDeviceSelect({
  devices,
  preferredDeviceId,
  disabled,
  onChange,
}: OutputDeviceSelectProps) {
  const defaultDevice = devices.find((device) => device.is_default);
  const preferredDeviceUnavailable =
    preferredDeviceId !== null && !devices.some((device) => device.id === preferredDeviceId);

  return (
    <label className="block min-w-0 space-y-1">
      <span className="block text-[11px] text-slate-400">Output device</span>
      <select
        value={preferredDeviceId ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value || null)}
        className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel-bg)] px-3 py-2 text-[13px] text-[var(--text-primary)] disabled:opacity-45"
      >
        <option value="">
          {defaultDevice ? `Follow Windows default: ${defaultDevice.name}` : "Follow Windows default"}
        </option>
        {preferredDeviceUnavailable && (
          <option value={preferredDeviceId} disabled>
            Selected device unavailable
          </option>
        )}
        {devices.map((device) => (
          <option key={device.id} value={device.id}>
            {device.name}{device.is_default ? " (Windows default)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
