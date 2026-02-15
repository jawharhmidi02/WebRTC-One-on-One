"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { io, Socket } from "socket.io-client";

const BACKEND_URL = "http://localhost:5000";

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    {
      urls: "turn:openrelay.metered.ca:80",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443?transport=tcp",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
  ],
};

type ConnectionState = "idle" | "connecting" | "connected" | "disconnected";

interface UseWebRTCReturn {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  connectionState: ConnectionState;
  error: string | null;
  joinRoom: (roomName: string) => void;
  leaveRoom: () => void;
}

export function useWebRTC(): UseWebRTCReturn {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("idle");
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const isActiveRef = useRef(false);

  const cleanup = useCallback(() => {
    isActiveRef.current = false;

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    setConnectionState("idle");
  }, []);

  const createPeerConnection = useCallback((targetId: string) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    const remote = new MediaStream();
    pc.ontrack = (event) => {
      event.streams[0].getTracks().forEach((track) => {
        remote.addTrack(track);
      });
      setRemoteStream(remote);
      setConnectionState("connected");
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit("ice-candidate", {
          targetId,
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (
        pc.connectionState === "disconnected" ||
        pc.connectionState === "failed"
      ) {
        setRemoteStream(null);
        setConnectionState("disconnected");
      }
    };

    peerConnectionRef.current = pc;
    return pc;
  }, []);

  const joinRoom = useCallback(
    (roomName: string) => {
      if (isActiveRef.current) return;
      isActiveRef.current = true;

      setError(null);
      setConnectionState("connecting");

      navigator.mediaDevices
        .getUserMedia({ video: true, audio: true })
        .then((stream) => {
          if (!isActiveRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          localStreamRef.current = stream;
          setLocalStream(stream);

          const socket = io(BACKEND_URL, {
            transports: ["websocket"],
          });
          socketRef.current = socket;

          socket.on("connect", () => {
            socket.emit("join-room", { roomName });
          });

          socket.on("connect_error", () => {
            setError("Failed to connect to server");
            cleanup();
          });

          socket.on("error-message", (data: { message: string }) => {
            setError(data.message);
            cleanup();
          });

          socket.on(
            "room-joined",
            async (data: { roomName: string; peers: string[] }) => {
              if (data.peers.length > 0) {
                const targetId = data.peers[0];
                const pc = createPeerConnection(targetId);

                try {
                  const offer = await pc.createOffer();
                  await pc.setLocalDescription(offer);
                  socket.emit("offer", {
                    targetId,
                    sdp: { type: offer.type, sdp: offer.sdp },
                  });
                } catch {
                  setError("Failed to create offer");
                }
              }
            },
          );

          socket.on("peer-joined", () => {});

          socket.on(
            "offer",
            async (data: {
              senderId: string;
              sdp: RTCSessionDescriptionInit;
            }) => {
              if (peerConnectionRef.current) {
                peerConnectionRef.current.close();
                peerConnectionRef.current = null;
              }
              const pc = createPeerConnection(data.senderId);

              try {
                await pc.setRemoteDescription(
                  new RTCSessionDescription(data.sdp),
                );
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                socket.emit("answer", {
                  targetId: data.senderId,
                  sdp: { type: answer.type, sdp: answer.sdp },
                });
              } catch {
                setError("Failed to handle offer");
              }
            },
          );

          socket.on(
            "answer",
            async (data: {
              senderId: string;
              sdp: RTCSessionDescriptionInit;
            }) => {
              try {
                if (peerConnectionRef.current) {
                  await peerConnectionRef.current.setRemoteDescription(
                    new RTCSessionDescription(data.sdp),
                  );
                }
              } catch {
                setError("Failed to handle answer");
              }
            },
          );

          socket.on(
            "ice-candidate",
            async (data: {
              senderId: string;
              candidate: RTCIceCandidateInit;
            }) => {
              try {
                if (peerConnectionRef.current) {
                  await peerConnectionRef.current.addIceCandidate(
                    new RTCIceCandidate(data.candidate),
                  );
                }
              } catch {}
            },
          );

          socket.on("peer-left", () => {
            if (peerConnectionRef.current) {
              peerConnectionRef.current.close();
              peerConnectionRef.current = null;
            }
            setRemoteStream(null);
            setConnectionState("connecting");
          });
        })
        .catch(() => {
          setError(
            "Camera/microphone access denied. Please allow access and try again.",
          );
          cleanup();
        });
    },
    [createPeerConnection, cleanup],
  );

  const leaveRoom = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit("leave-room");
    }
    cleanup();
  }, [cleanup]);

  return {
    localStream,
    remoteStream,
    connectionState,
    error,
    joinRoom,
    leaveRoom,
  };
}
