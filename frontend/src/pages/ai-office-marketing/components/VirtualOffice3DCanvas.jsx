import React, { useState, useRef, useMemo, useEffect, Component } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  Building2,
  Search,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  HelpCircle,
  MessageSquare,
  Sparkles,
  User,
  X,
  Wifi,
  WifiOff,
  FileSpreadsheet,
  ListChecks,
  Cpu,
} from 'lucide-react';
import AvatarPortrait from './AvatarPortrait';
import { STATUS_META, getStatusBadge } from './EmployeeChatDrawer';

// Wing slots mapped to the 4 architectural zones of the isometric cutaway diorama
const WORKSTATION_SLOTS = {
  EMP_COORDINATOR: { pos: [-3.1, 0, -3.6], rotY: 0, wing: 'NW' },
  EMP_EMAIL_RECEIVER: { pos: [-7.3, 0, 3.1], rotY: 0, wing: 'SW' },
  EMP_PO_READER: { pos: [-3.1, 0, 3.1], rotY: 0, wing: 'SW' },
  EMP_CUSTOMER_ANALYST: { pos: [-5.2, 0, 6.8], rotY: 0, wing: 'SW' },
  EMP_PO_VALIDATOR: { pos: [3.2, 0, 3.1], rotY: 0, wing: 'SE' },
  EMP_ERP_OPERATOR: { pos: [7.4, 0, 3.1], rotY: 0, wing: 'SE' },
  EMP_QUALITY_CHECKER: { pos: [3.2, 0, 6.8], rotY: 0, wing: 'SE' },
};

function resolveWorkstationSlot(emp) {
  if (emp?.value && WORKSTATION_SLOTS[emp.value]) {
    return WORKSTATION_SLOTS[emp.value];
  }
  return {
    pos: [emp?.desk?.pos_x || 0, 0, emp?.desk?.pos_z || 0],
    rotY: emp?.desk?.rotation_y || 0,
    wing: 'CUSTOM',
  };
}

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function Plant({ position = [0, 0, 0], scale = 1 }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.2, 0.5, 16]} />
        <meshStandardMaterial color="#e2dcd3" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.48, 0]}>
        <cylinderGeometry args={[0.23, 0.23, 0.06, 16]} />
        <meshStandardMaterial color="#5c4033" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <coneGeometry args={[0.38, 0.55, 7]} />
        <meshStandardMaterial color="#4c8c5c" roughness={0.75} />
      </mesh>
      <mesh position={[0.08, 0.95, 0.05]} rotation={[0.15, 0.4, 0]} castShadow>
        <coneGeometry args={[0.28, 0.48, 7]} />
        <meshStandardMaterial color="#60a86f" roughness={0.7} />
      </mesh>
    </group>
  );
}

function WoodWindowFrame({ position = [0, 1.5, 0], rotation = [0, 0, 0], width = 1.4, height = 1.15 }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <boxGeometry args={[width, height, 0.08]} />
        <meshStandardMaterial color="#a66c3e" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <boxGeometry args={[width - 0.14, height - 0.14, 0.085]} />
        <meshStandardMaterial color="#bde0f5" roughness={0.2} metalness={0.1} transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[0.05, height - 0.12, 0.095]} />
        <meshStandardMaterial color="#a66c3e" roughness={0.65} />
      </mesh>
    </group>
  );
}

function WhiteboardPanel({ position = [0, 1.45, 0], rotation = [0, 0, 0], accentColor = '#0ea5e9' }) {
  return (
    <group position={position} rotation={rotation}>
      {/* Frame */}
      <mesh castShadow>
        <boxGeometry args={[2.3, 1.2, 0.08]} />
        <meshStandardMaterial color="#334155" roughness={0.6} />
      </mesh>
      {/* White screen */}
      <mesh position={[0, 0, 0.045]}>
        <boxGeometry args={[2.14, 1.04, 0.02]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
      {/* Mini chart bars & line */}
      <mesh position={[-0.65, -0.18, 0.06]}>
        <boxGeometry args={[0.18, 0.32, 0.02]} />
        <meshStandardMaterial color={accentColor} />
      </mesh>
      <mesh position={[-0.4, -0.08, 0.06]}>
        <boxGeometry args={[0.18, 0.52, 0.02]} />
        <meshStandardMaterial color="#6366f1" />
      </mesh>
      <mesh position={[-0.15, -0.02, 0.06]}>
        <boxGeometry args={[0.18, 0.64, 0.02]} />
        <meshStandardMaterial color="#10b981" />
      </mesh>
      <mesh position={[0.48, 0.16, 0.06]}>
        <boxGeometry args={[0.75, 0.06, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      <mesh position={[0.42, 0.0, 0.06]}>
        <boxGeometry args={[0.62, 0.06, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      <mesh position={[0.5, -0.16, 0.06]}>
        <boxGeometry args={[0.78, 0.06, 0.02]} />
        <meshStandardMaterial color={accentColor} />
      </mesh>
    </group>
  );
}

function LoungeChair({ position = [0, 0, 0], rotationY = 0, cushionColor = '#f4b5a4' }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.32, 0.84]} />
        <meshStandardMaterial color={cushionColor} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.56, -0.3]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.44, 0.22]} />
        <meshStandardMaterial color={cushionColor} roughness={0.8} />
      </mesh>
      <mesh position={[-0.4, 0.42, 0.04]} castShadow>
        <boxGeometry args={[0.14, 0.3, 0.72]} />
        <meshStandardMaterial color={cushionColor} roughness={0.8} />
      </mesh>
      <mesh position={[0.4, 0.42, 0.04]} castShadow>
        <boxGeometry args={[0.14, 0.3, 0.72]} />
        <meshStandardMaterial color={cushionColor} roughness={0.8} />
      </mesh>
    </group>
  );
}

function OfficeArchitecture({ isDark }) {
  const wallMain = isDark ? '#334155' : '#f2f0ec';
  const wallTrim = isDark ? '#475569' : '#d8d3cb';
  const coralWall = isDark ? '#7c3f34' : '#eaa999';
  const woodNW = isDark ? '#543c2c' : '#e6c8a3';
  const woodNE = isDark ? '#473e35' : '#efe1ca';
  const corridorFloor = isDark ? '#2d3748' : '#e2d7c5';
  const studioBlue = isDark ? '#1e4268' : '#539ec8';
  const coralFloor = isDark ? '#462b29' : '#f7e5dc';

  return (
    <group>
      {/* Plinth Base Slab */}
      <mesh position={[0, -0.22, 0]} receiveShadow>
        <boxGeometry args={[21.2, 0.32, 20.2]} />
        <meshStandardMaterial color={isDark ? '#0f172a' : '#cbd5e1'} roughness={0.9} />
      </mesh>

      {/* NW Wing: Manager Office & Coordinator (Warm Parquet Wood) */}
      <mesh position={[-5.35, -0.02, -5.2]} receiveShadow>
        <boxGeometry args={[9.4, 0.08, 8.6]} />
        <meshStandardMaterial color={woodNW} roughness={0.85} />
      </mesh>

      {/* NE Wing: Meeting Room (Light Wood Floor) */}
      <mesh position={[5.35, -0.02, -5.2]} receiveShadow>
        <boxGeometry args={[9.4, 0.08, 8.6]} />
        <meshStandardMaterial color={woodNE} roughness={0.8} />
      </mesh>

      {/* SW Wing: Email Intake, PO Reader & Customer Analyst (Signature Studio Blue Floor) */}
      <mesh position={[-5.35, -0.02, 5.1]} receiveShadow>
        <boxGeometry args={[9.4, 0.08, 8.8]} />
        <meshStandardMaterial color={studioBlue} roughness={0.85} />
      </mesh>

      {/* SE Wing: Validator, ERP Operator & QC + Lounge (Warm Cream Floor) */}
      <mesh position={[5.35, -0.02, 5.1]} receiveShadow>
        <boxGeometry args={[9.4, 0.08, 8.8]} />
        <meshStandardMaterial color={coralFloor} roughness={0.85} />
      </mesh>

      {/* Central Connecting Hall / Corridor */}
      <mesh position={[0, -0.015, 0]} receiveShadow>
        <boxGeometry args={[20.1, 0.075, 1.85]} />
        <meshStandardMaterial color={corridorFloor} roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.015, 0]} receiveShadow>
        <boxGeometry args={[1.65, 0.075, 19.0]} />
        <meshStandardMaterial color={corridorFloor} roughness={0.85} />
      </mesh>

      {/* Outer Back Cutaway Walls (North & West — full height 2.5m with windows) */}
      <mesh position={[0, 1.25, -9.6]} castShadow receiveShadow>
        <boxGeometry args={[20.4, 2.5, 0.25]} />
        <meshStandardMaterial color={wallMain} roughness={0.75} />
      </mesh>
      <mesh position={[-10.15, 1.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.25, 2.5, 19.45]} />
        <meshStandardMaterial color={wallMain} roughness={0.75} />
      </mesh>

      {/* Outer Front Cutaway Low Walls (South & East — cutaway height 0.72m so camera isn't occluded) */}
      <mesh position={[0, 0.36, 9.6]} castShadow receiveShadow>
        <boxGeometry args={[20.4, 0.72, 0.24]} />
        <meshStandardMaterial color={wallTrim} roughness={0.75} />
      </mesh>
      <mesh position={[10.15, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.72, 19.45]} />
        <meshStandardMaterial color={coralWall} roughness={0.75} />
      </mesh>

      {/* Architectural Cutaway Internal Partitions */}
      {/* Between NW & NE */}
      <mesh position={[0.7, 1.05, -6.4]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 2.1, 6.2]} />
        <meshStandardMaterial color={wallMain} roughness={0.7} />
      </mesh>
      {/* Glass door accent to Meeting Room */}
      <mesh position={[0.7, 1.0, -2.2]}>
        <boxGeometry args={[0.08, 2.0, 2.1]} />
        <meshStandardMaterial color="#a5d8ff" transparent opacity={0.35} roughness={0.15} />
      </mesh>

      {/* Coral Accent Inner Wall for SE Wing */}
      <mesh position={[0.8, 1.05, 5.2]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 2.1, 6.6]} />
        <meshStandardMaterial color={coralWall} roughness={0.75} />
      </mesh>
      <mesh position={[-5.35, 1.05, 0.9]} castShadow receiveShadow>
        <boxGeometry args={[7.2, 2.1, 0.18]} />
        <meshStandardMaterial color={wallMain} roughness={0.75} />
      </mesh>

      {/* Wood-Framed Windows along North & West back walls */}
      <WoodWindowFrame position={[-7.5, 1.45, -9.44]} />
      <WoodWindowFrame position={[-5.3, 1.45, -9.44]} />
      <WoodWindowFrame position={[3.3, 1.45, -9.44]} />
      <WoodWindowFrame position={[-9.98, 1.45, -6.5]} rotation={[0, Math.PI / 2, 0]} />
      <WoodWindowFrame position={[-9.98, 1.45, 3.2]} rotation={[0, Math.PI / 2, 0]} />
      <WoodWindowFrame position={[-9.98, 1.45, 6.2]} rotation={[0, Math.PI / 2, 0]} />

      {/* Chart Whiteboards (Meeting Room & Blue PO Studio) */}
      <WhiteboardPanel position={[6.5, 1.45, -9.42]} accentColor="#6366f1" />
      <WhiteboardPanel position={[-5.2, 1.42, 1.03]} accentColor="#06b6d4" />

      {/* Marketing Manager Executive Room Furniture (NW Back-Left) */}
      <group position={[-7.3, 0, -6.7]}>
        {/* Walnut executive desk */}
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 0.12, 1.15]} />
          <meshStandardMaterial color="#7c4f31" roughness={0.65} />
        </mesh>
        <mesh position={[-1.12, 0.35, 0]} castShadow>
          <boxGeometry args={[0.12, 0.7, 1.05]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        <mesh position={[1.12, 0.35, 0]} castShadow>
          <boxGeometry args={[0.12, 0.7, 1.05]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        {/* Dual Manager Monitors */}
        <mesh position={[0, 1.05, -0.25]} castShadow>
          <boxGeometry args={[1.1, 0.56, 0.07]} />
          <meshStandardMaterial color="#1e293b" emissive="#0ea5e9" emissiveIntensity={0.22} />
        </mesh>
        {/* Gray Executive Sofa */}
        <mesh position={[-1.45, 0.28, 2.2]} castShadow receiveShadow>
          <boxGeometry args={[0.9, 0.48, 2.2]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} />
        </mesh>
        <mesh position={[-1.8, 0.58, 2.2]} castShadow>
          <boxGeometry args={[0.2, 0.55, 2.2]} />
          <meshStandardMaterial color="#64748b" roughness={0.85} />
        </mesh>
        <Html position={[0, 1.65, -0.4]} center zIndexRange={[15, 0]}>
          <div className="px-2 py-0.5 rounded-full bg-amber-500/90 text-white text-[9px] font-bold tracking-wider shadow-md whitespace-nowrap pointer-events-none">
            RUANG MANAGER MARKETING
          </div>
        </Html>
      </group>

      {/* Meeting Room Oval Conference Table + 6 Chairs (NE Wing) */}
      <group position={[5.6, 0, -5.1]}>
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.45, 1.45, 0.1, 28]} />
          <meshStandardMaterial color="#e8dfd3" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.45, 0.55, 0.7, 16]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const angle = (i * Math.PI) / 3;
          const cx = Math.cos(angle) * 2.0;
          const cz = Math.sin(angle) * 2.0;
          return (
            <group key={i} position={[cx, 0, cz]} rotation={[0, -angle + Math.PI / 2, 0]}>
              <mesh position={[0, 0.42, 0]} castShadow>
                <boxGeometry args={[0.52, 0.1, 0.52]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
              <mesh position={[0, 0.72, -0.22]} castShadow>
                <boxGeometry args={[0.48, 0.55, 0.1]} />
                <meshStandardMaterial color="#475569" />
              </mesh>
            </group>
          );
        })}
        <Html position={[0, 1.55, 0]} center zIndexRange={[15, 0]}>
          <div className="px-2 py-0.5 rounded-full bg-slate-800/85 text-slate-100 text-[9px] font-bold tracking-wider shadow whitespace-nowrap pointer-events-none">
            RUANG MEETING
          </div>
        </Html>
      </group>

      {/* Cozy Reception / Lounge Chairs (SE Wing Corner) */}
      <group position={[7.4, 0, 7.1]}>
        <LoungeChair position={[-0.95, 0, -0.5]} rotationY={0.4} />
        <LoungeChair position={[0.95, 0, -0.5]} rotationY={-0.4} />
        <mesh position={[0, 0.25, 0.6]} castShadow receiveShadow>
          <cylinderGeometry args={[0.52, 0.52, 0.08, 20]} />
          <meshStandardMaterial color="#d6b48a" roughness={0.6} />
        </mesh>
      </group>

      {/* Corner Plants */}
      <Plant position={[-9.3, 0, -8.8]} scale={1.1} />
      <Plant position={[9.2, 0, -8.8]} scale={1.0} />
      <Plant position={[-9.2, 0, 8.6]} scale={0.95} />
      <Plant position={[9.3, 0, 8.6]} scale={1.05} />
    </group>
  );
}

function Workstation3D({
  employee,
  selected,
  hovered,
  isDark,
  speechText,
  onSelect,
  onHoverChange,
}) {
  const slot = resolveWorkstationSlot(employee);
  const avatarGroupRef = useRef(null);
  const ringRef = useRef(null);
  const headRef = useRef(null);

  const status = employee?.current_status || 'OFFLINE';
  const meta = STATUS_META[status] || STATUS_META.OFFLINE;
  const primaryColor = employee?.avatar?.primary_color || '#6366f1';
  const accentColor = employee?.avatar?.accent_color || '#06b6d4';

  const isActiveThinking = status === 'THINKING' || status === 'WORKING';
  const isOffline = status === 'OFFLINE';

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (ringRef.current) {
      if (isActiveThinking) {
        const pulse = 1 + Math.sin(t * 4.2) * 0.14;
        ringRef.current.scale.set(pulse, pulse, 1);
      } else if (status === 'WAITING_APPROVAL') {
        const pulse = 1 + Math.sin(t * 2.5) * 0.1;
        ringRef.current.scale.set(pulse, pulse, 1);
      } else {
        ringRef.current.scale.set(1, 1, 1);
      }
    }

    if (avatarGroupRef.current) {
      if (status === 'WORKING') {
        avatarGroupRef.current.position.y = Math.sin(t * 6.0) * 0.03;
      } else if (status === 'THINKING') {
        avatarGroupRef.current.position.y = Math.sin(t * 3.0) * 0.04;
      } else if (status === 'AVAILABLE') {
        avatarGroupRef.current.position.y = Math.sin(t * 1.4) * 0.012;
      } else {
        avatarGroupRef.current.position.y = 0;
      }
    }

    if (headRef.current) {
      if (status === 'THINKING') {
        headRef.current.rotation.z = Math.sin(t * 2.4) * 0.12;
        headRef.current.rotation.y = Math.sin(t * 1.6) * 0.15;
      } else if (status === 'WORKING') {
        headRef.current.rotation.z = 0;
        headRef.current.rotation.y = Math.sin(t * 3.5) * 0.08;
      } else {
        headRef.current.rotation.z = 0;
        headRef.current.rotation.y = 0;
      }
    }
  });

  const showBubble = Boolean(
    selected ||
      hovered ||
      status === 'THINKING' ||
      status === 'WORKING' ||
      status === 'WAITING_APPROVAL' ||
      status === 'FAILED' ||
      (speechText && speechText.length > 0)
  );

  const shortFirstName = (employee?.name || employee?.value || '').split('—')[0].trim();

  return (
    <group
      position={slot.pos}
      rotation={[0, slot.rotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(employee);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverChange(employee.value);
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
        onHoverChange(null);
      }}
    >
      {/* Glowing Real-Time Status Ring on Floor */}
      <mesh ref={ringRef} position={[0, 0.035, 0.25]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.92, 1.12, 36]} />
        <meshBasicMaterial
          color={meta.hex}
          transparent
          opacity={selected ? 0.95 : isOffline ? 0.35 : 0.78}
        />
      </mesh>

      {/* Workstation Desk */}
      <group position={[0, 0, -0.35]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.0, 0.09, 0.92]} />
          <meshStandardMaterial color={isDark ? '#334155' : '#f1e7d8'} roughness={0.65} />
        </mesh>
        {/* Legs */}
        <mesh position={[-0.86, 0.35, 0]} castShadow>
          <boxGeometry args={[0.08, 0.7, 0.78]} />
          <meshStandardMaterial color="#475569" roughness={0.7} />
        </mesh>
        <mesh position={[0.86, 0.35, 0]} castShadow>
          <boxGeometry args={[0.08, 0.7, 0.78]} />
          <meshStandardMaterial color="#475569" roughness={0.7} />
        </mesh>

        {/* Monitor Stand & Glowing Screen */}
        <mesh position={[0, 0.84, -0.22]} castShadow>
          <cylinderGeometry args={[0.05, 0.08, 0.18, 12]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 1.07, -0.22]} castShadow>
          <boxGeometry args={[0.96, 0.46, 0.06]} />
          <meshStandardMaterial
            color="#0f172a"
            emissive={isOffline ? '#0f172a' : meta.hex}
            emissiveIntensity={isActiveThinking ? 0.85 : isOffline ? 0.04 : 0.32}
          />
        </mesh>
        {/* Keyboard */}
        <mesh position={[0, 0.775, 0.14]} castShadow>
          <boxGeometry args={[0.56, 0.02, 0.2]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
      </group>

      {/* Swivel Chair */}
      <group position={[0, 0, 0.48]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[0.58, 0.09, 0.54]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 0.74, 0.22]} castShadow>
          <boxGeometry args={[0.54, 0.56, 0.09]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 0.2, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.08, 0.4, 10]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
      </group>

      {/* Animated Stylized Seated Employee Figure */}
      <group ref={avatarGroupRef} position={[0, 0.46, 0.42]}>
        {/* Torso */}
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.23, 0.48, 16]} />
          <meshStandardMaterial color={primaryColor} roughness={0.65} />
        </mesh>
        {/* Arms */}
        <mesh position={[-0.24, 0.32, -0.14]} rotation={[0.7, 0, 0.15]} castShadow>
          <capsuleGeometry args={[0.06, 0.24, 6, 10]} />
          <meshStandardMaterial color={primaryColor} roughness={0.65} />
        </mesh>
        <mesh position={[0.24, 0.32, -0.14]} rotation={[0.7, 0, -0.15]} castShadow>
          <capsuleGeometry args={[0.06, 0.24, 6, 10]} />
          <meshStandardMaterial color={primaryColor} roughness={0.65} />
        </mesh>
        {/* Head */}
        <group ref={headRef} position={[0, 0.72, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.21, 18, 18]} />
            <meshStandardMaterial color="#f5cbb2" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.07, 0.03]}>
            <sphereGeometry args={[0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial color={accentColor} roughness={0.75} />
          </mesh>
        </group>
      </group>

      {/* Floating Teardrop Avatar Pin & Live Activity Speech Bubble */}
      <Html position={[0, 2.05, 0.15]} center zIndexRange={[20, 0]}>
        <div
          onClick={(e) => {
            e.stopPropagation();
            onSelect(employee);
          }}
          className="relative flex flex-col items-center cursor-pointer select-none group"
        >
          {/* Speech / Activity Bubble */}
          {showBubble && (
            <div
              className={`mb-1.5 max-w-[185px] px-2.5 py-1 rounded-xl border text-[10px] font-medium shadow-lg backdrop-blur-sm transition-all ${
                status === 'THINKING'
                  ? 'bg-violet-600 text-white border-violet-400 animate-pulse'
                  : status === 'WORKING'
                  ? 'bg-cyan-600 text-white border-cyan-400'
                  : status === 'FAILED'
                  ? 'bg-rose-600 text-white border-rose-400'
                  : status === 'WAITING_APPROVAL'
                  ? 'bg-amber-500 text-white border-amber-300'
                  : isDark
                  ? 'bg-slate-900/95 text-slate-100 border-slate-700'
                  : 'bg-white/95 text-slate-800 border-slate-200'
              }`}
            >
              <span className="line-clamp-2 leading-tight">
                {speechText || employee.current_activity || meta.desc}
              </span>
            </div>
          )}

          {/* Reference-Style Teardrop Pin */}
          <div
            className={`relative transition-transform duration-200 ${
              selected ? 'scale-110' : 'group-hover:scale-110'
            }`}
          >
            <div
              className="w-12 h-12 rounded-full rounded-br-none rotate-45 p-1 shadow-lg border-2 flex items-center justify-center transition-colors"
              style={{
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: selected ? '#22d3ee' : meta.hex,
              }}
            >
              <div className="-rotate-45 w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                <AvatarPortrait code={employee.value} size={40} />
              </div>
            </div>

            {/* Status Dot on Pin */}
            <span
              className={`absolute -bottom-0.5 right-0 w-3 h-3 rounded-full border-2 ${
                isDark ? 'border-slate-900' : 'border-white'
              } ${meta.dotClass}`}
            />
          </div>

          {/* Crisp Mini Name Pill */}
          <span
            className={`mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold shadow border ${
              selected
                ? 'bg-cyan-500 text-white border-cyan-400'
                : isDark
                ? 'bg-slate-900/90 text-slate-200 border-slate-700'
                : 'bg-white/90 text-slate-700 border-slate-200'
            }`}
          >
            {shortFirstName}
          </span>
        </div>
      </Html>
    </group>
  );
}

// Bridges OrbitControls ref + camera zoom presets cleanly inside Canvas
function CameraController({ controlsRef, zoomSignal, resetSignal, onZoomChange }) {
  const { camera } = useThree();

  useEffect(() => {
    if (!zoomSignal) return;
    const next = THREE.MathUtils.clamp(camera.zoom * zoomSignal.factor, 18, 68);
    camera.zoom = next;
    camera.updateProjectionMatrix();
    onZoomChange(Math.round((next / 34) * 100));
  }, [zoomSignal, camera, onZoomChange]);

  useEffect(() => {
    if (!resetSignal) return;
    camera.position.set(24, 24, 24);
    camera.zoom = 34;
    camera.updateProjectionMatrix();
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
    onZoomChange(100);
  }, [resetSignal, camera, controlsRef, onZoomChange]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minZoom={18}
      maxZoom={68}
      minPolarAngle={0.45}
      maxPolarAngle={1.25}
      onChange={() => {
        onZoomChange(Math.round((camera.zoom / 34) * 100));
      }}
    />
  );
}

export default function VirtualOffice3DCanvas({
  employees = [],
  rooms = [],
  isDark = false,
  sseState = 'connecting',
  lastEventMsg = '',
  speechBubbles = {},
  poCount = 0,
  taskCount = 0,
  selectedEmployee,
  onSelectEmployee,
  onOpenChat,
  onPingQwen,
  onOpenProfile,
  onSwitchToWorkflow,
}) {
  const [hoveredCode, setHoveredCode] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showLegend, setShowLegend] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);
  const [zoomSignal, setZoomSignal] = useState(null);
  const [resetSignal, setResetSignal] = useState(0);

  const controlsRef = useRef(null);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return employees.filter(
      (e) =>
        (e.name || '').toLowerCase().includes(q) ||
        (e.job_title || '').toLowerCase().includes(q) ||
        (e.value || '').toLowerCase().includes(q)
    );
  }, [employees, searchQuery]);

  const fallbackGrid = (
    <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {rooms.map((room) => {
        const emp = employees.find((e) => e?.desk?.room_code === room.room_code);
        return (
          <div
            key={room.room_code}
            onClick={() => emp && onSelectEmployee && onSelectEmployee(emp)}
            className={`rounded-2xl border p-4 cursor-pointer ${
              isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <p className="text-[10px] font-mono text-cyan-500">{room.signage_text}</p>
            <h4 className="text-sm font-bold mt-1">{room.name}</h4>
            {emp && (
              <div className="mt-2 flex items-center gap-2">
                <AvatarPortrait code={emp.value} size={32} className="rounded-full" />
                <div>
                  <p className="text-xs font-semibold">{emp.name}</p>
                  <p className="text-[11px] text-slate-400">{emp.current_status}</p>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const activeSelectedStatus = selectedEmployee
    ? getStatusBadge(selectedEmployee.current_status, isDark)
    : null;

  return (
    <div
      className={`relative w-full h-[calc(100vh-230px)] min-h-[580px] rounded-2xl border overflow-hidden select-none ${
        isDark ? 'bg-[#0d1526] border-slate-800' : 'bg-[#d7e5ea] border-slate-200 shadow-sm'
      }`}
    >
      {/* Top-Left Floating Pill (Reference Style) */}
      <div className="absolute top-3.5 left-3.5 z-20 flex flex-wrap items-center gap-2">
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border shadow-md backdrop-blur-md ${
            isDark ? 'bg-slate-900/90 border-slate-700 text-white' : 'bg-white/95 border-slate-200 text-slate-900'
          }`}
        >
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold leading-none">AdyaAI Office</p>
            <p className="text-[10px] text-slate-400 leading-none mt-0.5">Departemen Marketing · Qwen3.5:4b</p>
          </div>
        </div>

        {/* Search Input Pill */}
        <div className="relative">
          <div
            className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl border shadow-md backdrop-blur-md ${
              isDark ? 'bg-slate-900/90 border-slate-700 text-white' : 'bg-white/95 border-slate-200 text-slate-900'
            }`}
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari karyawan AI..."
              className="w-36 sm:w-44 bg-transparent text-xs outline-none placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {filteredEmployees.length > 0 && (
            <div
              className={`absolute left-0 mt-1.5 w-64 rounded-2xl border shadow-xl overflow-hidden backdrop-blur-md ${
                isDark ? 'bg-slate-900/95 border-slate-700 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-900'
              }`}
            >
              {filteredEmployees.map((emp) => (
                <button
                  key={emp.value}
                  type="button"
                  onClick={() => {
                    onSelectEmployee(emp);
                    setSearchQuery('');
                  }}
                  className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs transition-colors cursor-pointer ${
                    isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                  }`}
                >
                  <AvatarPortrait code={emp.value} size={28} className="rounded-full flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{emp.name}</p>
                    <p className="text-[10px] text-slate-400 truncate">{emp.job_title}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top-Right Vertical Quick Dock (Reference Style) */}
      <div
        className={`absolute top-3.5 right-3.5 z-20 flex flex-col items-center gap-2 p-1.5 rounded-2xl border shadow-md backdrop-blur-md ${
          isDark ? 'bg-slate-900/90 border-slate-700 text-slate-200' : 'bg-white/95 border-slate-200 text-slate-700'
        }`}
      >
        <div
          className="p-2 rounded-xl"
          title={sseState === 'connected' ? 'SSE Real-Time Terhubung' : 'SSE Siaga'}
        >
          {sseState === 'connected' ? (
            <Wifi className="w-4 h-4 text-emerald-500" />
          ) : (
            <WifiOff className="w-4 h-4 text-slate-400" />
          )}
        </div>

        <button
          type="button"
          onClick={onSwitchToWorkflow}
          className={`relative p-2 rounded-xl transition-colors cursor-pointer ${
            isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
          }`}
          title="Lihat Antrean Customer PO"
        >
          <FileSpreadsheet className="w-4 h-4 text-indigo-500" />
          <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-4 rounded-full bg-indigo-500 text-white text-[9px] font-bold flex items-center justify-center">
            {poCount}
          </span>
        </button>

        <button
          type="button"
          onClick={onSwitchToWorkflow}
          className={`relative p-2 rounded-xl transition-colors cursor-pointer ${
            isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
          }`}
          title="Lihat Daftar Tugas Karyawan AI"
        >
          <ListChecks className="w-4 h-4 text-cyan-500" />
          <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-4 rounded-full bg-cyan-500 text-white text-[9px] font-bold flex items-center justify-center">
            {taskCount}
          </span>
        </button>
      </div>

      {/* Interactive 3D Isometric Office Canvas */}
      <WebGLErrorBoundary fallback={fallbackGrid}>
        <Canvas
          shadows
          orthographic
          dpr={[1, 2]}
          camera={{ position: [24, 24, 24], zoom: 34, near: -100, far: 200 }}
          onPointerMissed={() => onSelectEmployee && onSelectEmployee(null)}
        >
          <color attach="background" args={[isDark ? '#0d1526' : '#d7e5ea']} />

          {/* Studio Lighting */}
          <ambientLight intensity={isDark ? 0.65 : 0.92} />
          <directionalLight
            position={[18, 28, 16]}
            intensity={isDark ? 1.05 : 1.15}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-camera-left={-18}
            shadow-camera-right={18}
            shadow-camera-top={18}
            shadow-camera-bottom={-18}
          />
          <directionalLight position={[-14, 10, -10]} intensity={0.35} />

          <CameraController
            controlsRef={controlsRef}
            zoomSignal={zoomSignal}
            resetSignal={resetSignal}
            onZoomChange={setZoomPct}
          />

          <group position={[0, -0.4, 0]}>
            <OfficeArchitecture isDark={isDark} />

            {employees.map((emp) => (
              <Workstation3D
                key={emp.value}
                employee={emp}
                selected={selectedEmployee?.value === emp.value}
                hovered={hoveredCode === emp.value}
                isDark={isDark}
                speechText={speechBubbles[emp.value]}
                onSelect={onSelectEmployee}
                onHoverChange={setHoveredCode}
              />
            ))}
          </group>
        </Canvas>
      </WebGLErrorBoundary>

      {/* Center/Bottom Reference-Style Popover Card when an Avatar/Desk is Clicked */}
      {selectedEmployee && (
        <div className="pointer-events-none fixed sm:absolute bottom-14 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-xs">
          <div
            className={`pointer-events-auto relative rounded-3xl border px-5 pt-11 pb-4 text-center shadow-2xl backdrop-blur-md ${
              isDark
                ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                : 'bg-white/95 border-slate-200 text-slate-900'
            }`}
          >
            {/* Overlapping Circular Portrait (Josh Logan style) */}
            <div className="absolute -top-8 left-1/2 -translate-x-1/2">
              <div
                className={`relative rounded-full p-1 shadow-xl ${
                  isDark ? 'bg-slate-900' : 'bg-white'
                }`}
              >
                <AvatarPortrait code={selectedEmployee.value} size={60} className="rounded-full" />
                <span
                  className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 ${
                    isDark ? 'border-slate-900' : 'border-white'
                  } ${activeSelectedStatus?.dotClass}`}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectEmployee(null)}
              className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Tutup kartu"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-sm font-bold leading-snug">{selectedEmployee.name}</h3>
            <p className="text-[11px] font-medium text-slate-400 mt-0.5">
              {selectedEmployee.job_title}
            </p>

            <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-500 font-mono text-[10px] font-semibold">
              <Cpu className="w-3 h-3" />
              <span>OLLAMA · {selectedEmployee.model_name || 'qwen3.5:4b'}</span>
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-slate-400 line-clamp-2">
              {selectedEmployee.current_activity}
            </p>

            {/* 3 Reference-Style Circular Action Buttons */}
            <div className="mt-3.5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenChat && onOpenChat(selectedEmployee)}
                className="flex flex-col items-center gap-1 group cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                  <MessageSquare className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-semibold">Chat Qwen</span>
              </button>

              <button
                type="button"
                onClick={() => onPingQwen && onPingQwen(selectedEmployee)}
                className="flex flex-col items-center gap-1 group cursor-pointer"
              >
                <span
                  className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-amber-300'
                      : 'bg-amber-50 border-amber-200 text-amber-600'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-semibold">Tes Qwen</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenProfile && onOpenProfile(selectedEmployee)}
                className="flex flex-col items-center gap-1 group cursor-pointer"
              >
                <span
                  className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-200'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  <User className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-semibold">Profil</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Left Live Event Ticker */}
      <div className="hidden sm:flex absolute bottom-3.5 left-3.5 z-20 items-center gap-2">
        <div
          className={`px-3 py-1.5 rounded-xl border text-[11px] font-mono shadow-md backdrop-blur-md ${
            isDark ? 'bg-slate-900/90 border-slate-700 text-slate-300' : 'bg-white/95 border-slate-200 text-slate-600'
          }`}
        >
          {lastEventMsg
            ? `SSE Live: ${lastEventMsg}`
            : 'Klik avatar atau meja di kantor 3D untuk Chat Qwen & lihat profil'}
        </div>
      </div>

      {/* Bottom-Right Zoom & Legend Controls (Reference Style) */}
      <div className="absolute bottom-3.5 right-3.5 z-20 flex flex-col items-end gap-2">
        {showLegend && (
          <div
            className={`w-60 rounded-2xl border p-3 text-[11px] shadow-xl backdrop-blur-md ${
              isDark ? 'bg-slate-900/95 border-slate-700 text-slate-200' : 'bg-white/95 border-slate-200 text-slate-700'
            }`}
          >
            <p className="font-bold mb-2 text-xs">Legenda Status Agen AI</p>
            <div className="space-y-1.5">
              {Object.entries(STATUS_META).map(([k, v]) => (
                <div key={k} className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${v.dotClass}`} />
                  <span className="font-semibold">{v.label}</span>
                  <span className="text-[10px] text-slate-400 truncate">— {v.desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          className={`flex items-center gap-1 px-2 py-1.5 rounded-2xl border shadow-md backdrop-blur-md ${
            isDark ? 'bg-slate-900/90 border-slate-700 text-slate-200' : 'bg-white/95 border-slate-200 text-slate-700'
          }`}
        >
          <button
            type="button"
            onClick={() => setZoomSignal({ factor: 0.85, nonce: Date.now() })}
            className="p-1.5 rounded-xl hover:bg-slate-500/15 cursor-pointer"
            title="Perkecil"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-1.5 font-mono text-[11px] font-semibold min-w-[42px] text-center">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => setZoomSignal({ factor: 1.18, nonce: Date.now() })}
            className="p-1.5 rounded-xl hover:bg-slate-500/15 cursor-pointer"
            title="Perbesar"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" />
          <button
            type="button"
            onClick={() => setResetSignal((n) => n + 1)}
            className="p-1.5 rounded-xl hover:bg-slate-500/15 cursor-pointer"
            title="Reset posisi kamera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            className="p-1.5 rounded-xl hover:bg-slate-500/15 cursor-pointer"
            title="Legenda status"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
