"use client";

import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from "@xyflow/react";
import { X } from "lucide-react";
import { memo, useState } from "react";
import type { FlowRouteEdge } from "./types";

export const RouteEdge = memo(function RouteEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  markerEnd,
  data,
}: EdgeProps<FlowRouteEdge>) {
  const [hovered, setHovered] = useState(false);
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
  });

  const status = data?.status;
  const pending = data?.pendingProposal;
  const delivered = status === "delivered";
  const sending = status === "sending";
  const showControls = selected || hovered;

  return (
    <g
      className="route-edge-group"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={22}
        className={`route-edge-path${sending ? " route-edge-sending" : ""}${delivered ? " route-edge-delivered" : ""}${selected ? " route-edge-selected" : ""}`}
      />
      <EdgeLabelRenderer>
        <div
          className={`route-edge-label nodrag nopan${showControls ? " route-edge-label-active" : ""}`}
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <span className="route-edge-format mono">{data?.format}</span>
          {pending && (
            <button
              type="button"
              className="route-edge-review"
              onClick={(event) => {
                event.stopPropagation();
                data?.onReviewProposal(pending);
              }}
            >
              Review
            </button>
          )}
          {showControls && data && (
            <button
              type="button"
              className="route-edge-delete"
              aria-label={`Remove ${data.format} route`}
              title="Remove route"
              onClick={(event) => {
                event.stopPropagation();
                data.onRemove(id);
              }}
            >
              <X size={11} strokeWidth={2.1} aria-hidden="true" />
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </g>
  );
});
