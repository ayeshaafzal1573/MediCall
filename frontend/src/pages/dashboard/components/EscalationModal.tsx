import React, { useState } from "react";
import { AlertTriangle, X, Send } from "lucide-react";
import { apiService } from "../../../services/api";

interface EscalationModalProps {
  isOpen: boolean;
  onClose: () => void;
  callEvent: {
    id: string;
    room?: { roomNumber: string };
    station?: { name: string };
    shift: string;
    responseTimeSeconds: number | null;
    timestamp: string;
  };
  nurses: Array<{ id: string; name: string; email?: string }>;
  outlierThreshold: number;
  onSuccess?: () => void;
}

const EscalationModal: React.FC<EscalationModalProps> = ({
  isOpen,
  onClose,
  callEvent,
  nurses,
  outlierThreshold,
  onSuccess,
}) => {
  const [selectedNurseId, setSelectedNurseId] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const formatRoom = (roomNumber: string): string => {
    if (!roomNumber) return "N/A";
    const parts = roomNumber.split("-");
    if (parts.length >= 2) {
      return `${parts[0]}-${parts[1].padStart(2, "0")}`;
    }
    return roomNumber;
  };

  const handleSubmit = async () => {
    if (!selectedNurseId) {
      setError("Please select a nurse");
      return;
    }
    if (!reason.trim()) {
      setError("Please provide a reason for escalation");
      return;
    }

    const selectedNurse = nurses.find((n) => n.id === selectedNurseId);
    if (!selectedNurse) {
      setError("Selected nurse not found");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await apiService.createEscalation({
        callEventId: callEvent.id,
        nurseUserId: selectedNurseId,
        nurseName: selectedNurse.name,
        reason: reason.trim(),
      });

      onSuccess?.();
      onClose();
      setSelectedNurseId("");
      setReason("");
    } catch (err: any) {
      setError(err.message || "Failed to create escalation");
    } finally {
      setIsSubmitting(false);
    }
  };

  const responseTimeMinutes = callEvent.responseTimeSeconds
    ? `${Math.floor(callEvent.responseTimeSeconds / 60)}m ${callEvent.responseTimeSeconds % 60}s`
    : "N/A";

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-red-500 to-red-600 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 rounded-full p-2">
                <AlertTriangle className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">Escalate Outlier Call</h3>
                <p className="text-red-100 text-sm">Response time exceeded threshold</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-white/80 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Call Details */}
        <div className="px-6 py-4 bg-red-50 border-b border-red-100">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-gray-500">Room:</span>
              <span className="ml-2 font-semibold text-gray-800">
                {callEvent.room?.roomNumber ? formatRoom(callEvent.room.roomNumber) : "N/A"}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Ward:</span>
              <span className="ml-2 font-semibold text-gray-800">
                {callEvent.station?.name || "N/A"}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Shift:</span>
              <span className="ml-2 font-semibold text-gray-800">
                {callEvent.shift === "MORNING"
                  ? "Morning"
                  : callEvent.shift === "EVENING"
                    ? "Evening"
                    : "Night"}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Response Time:</span>
              <span className="ml-2 font-semibold text-red-600">
                {responseTimeMinutes}
              </span>
            </div>
          </div>
          <div className="mt-2 text-xs text-red-600">
            Threshold: {Math.floor(outlierThreshold / 60)}m {outlierThreshold % 60}s
          </div>
        </div>

        {/* Form */}
        <div className="px-6 py-4 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Nurse *
            </label>
            <select
              value={selectedNurseId}
              onChange={(e) => {
                setSelectedNurseId(e.target.value);
                setError(null);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500"
            >
              <option value="">Select a nurse...</option>
              {nurses.map((nurse) => (
                <option key={nurse.id} value={nurse.id}>
                  {nurse.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Reason for Escalation *
            </label>
            <textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              rows={3}
              placeholder="Explain why this call exceeded the response time threshold..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {isSubmitting ? "Submitting..." : "Escalate"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EscalationModal;
