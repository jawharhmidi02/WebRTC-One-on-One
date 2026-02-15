"use client";

import { useEffect, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useWebRTC } from "@/hooks/use-webrtc";
import { Button } from "@/components/ui/button";

export default function RoomPage() {
  const params = useParams<{ roomName: string }>();
  const router = useRouter();
  const roomName = params.roomName;

  const {
    localStream,
    remoteStream,
    connectionState,
    error,
    joinRoom,
    leaveRoom,
  } = useWebRTC();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (roomName) {
      joinRoom(roomName);
    }
    return () => {
      leaveRoom();
    };
  }, [roomName, joinRoom, leaveRoom]);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  const handleLeave = useCallback(() => {
    leaveRoom();
    router.push("/");
  }, [leaveRoom, router]);

  const statusLabel = (() => {
    switch (connectionState) {
      case "connecting":
        return "Waiting for peer…";
      case "connected":
        return "Connected";
      case "disconnected":
        return "Peer disconnected";
      default:
        return "";
    }
  })();

  return (
    <main className="relative flex h-screen w-screen flex-col bg-black">
      {/* Remote video — full screen */}
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        className="h-full w-full object-cover"
      />

      {/* Local video — small overlay */}
      <video
        ref={localVideoRef}
        autoPlay
        playsInline
        muted
        className="absolute right-4 top-4 h-36 w-48 rounded-lg border border-border bg-muted object-cover shadow-lg"
      />

      {/* Top bar */}
      <div className="absolute left-4 top-4 flex items-center gap-3">
        <div className="rounded-md bg-background/80 px-3 py-1.5 text-sm font-medium backdrop-blur-sm">
          {roomName}
        </div>
        {statusLabel && (
          <div className="rounded-md bg-background/80 px-3 py-1.5 text-xs text-muted-foreground backdrop-blur-sm">
            {statusLabel}
          </div>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2 rounded-md bg-destructive px-4 py-2 text-sm text-white">
          {error}
        </div>
      )}

      {/* No remote stream placeholder */}
      {!remoteStream && connectionState !== "idle" && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center text-muted-foreground">
            <div className="mb-2 text-lg font-medium">
              {connectionState === "connecting"
                ? "Waiting for someone to join…"
                : "Peer disconnected"}
            </div>
            <div className="text-sm">
              Share the room name{" "}
              <span className="font-mono font-bold text-foreground">
                {roomName}
              </span>{" "}
              with someone
            </div>
          </div>
        </div>
      )}

      {/* Bottom controls */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
        <Button variant="destructive" size="lg" onClick={handleLeave}>
          Leave
        </Button>
      </div>
    </main>
  );
}
