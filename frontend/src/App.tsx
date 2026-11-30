import { useCallback, useEffect, useState } from 'react';
import { ChatHeader } from './components/ChatHeader';
import { DisplayNameGate } from './components/DisplayNameGate';
import { MessageComposer } from './components/MessageComposer';
import { MessageList } from './components/MessageList';
import { RoomDetailsPanel } from './components/RoomDetailsPanel';
import { RoomSidebar } from './components/RoomSidebar';
import { useChatRoom } from './hooks/useChatRoom';
import { useTheme } from './hooks/useTheme';
import { createRoom, getRooms } from './services/api';
import type { Room } from './types/chat';

const SESSION_NAME_KEY = 'chat_display_name';
const SESSION_ROOM_KEY = 'chat_active_room';
const SIDEBAR_OPEN_KEY = 'chat_sidebar_open';
const RIGHT_PANEL_OPEN_KEY = 'chat_right_panel_open';

export function App() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState<string | null>(() => {
    return sessionStorage.getItem(SESSION_NAME_KEY);
  });
  const [activeRoomId, setActiveRoomId] = useState<string | null>(() => {
    return sessionStorage.getItem(SESSION_ROOM_KEY);
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [scrollToBottomTrigger, setScrollToBottomTrigger] = useState(0);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_OPEN_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(RIGHT_PANEL_OPEN_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const {
    isNightShift,
    toggleNightShift,
    themeColor,
    chatBg,
    applyRoomThemePreset,
    fontSize,
    setFontSize,
  } = useTheme(displayName ? activeRoomId : null);

  const toggleDesktopSidebar = useCallback(() => {
    setIsDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_OPEN_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleRightPanel = useCallback(() => {
    setIsRightPanelOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(RIGHT_PANEL_OPEN_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const loadRooms = useCallback(async () => {
    setIsLoadingRooms(true);
    setRoomsError(null);
    try {
      const list = await getRooms();
      setRooms(list);
    } catch (err) {
      setRoomsError(
        err instanceof Error ? err.message : 'Không thể tải danh sách phòng.',
      );
    } finally {
      setIsLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const {
    messages,
    connectionStatus,
    isLoadingHistory,
    historyError,
    sendMessage,
    retryMessage,
    dismissFailedMessage,
    reconnectNow,
  } = useChatRoom({
    roomId: displayName ? activeRoomId : null,
    displayName,
  });

  const handleJoin = (name: string, roomId: string) => {
    sessionStorage.setItem(SESSION_NAME_KEY, name);
    sessionStorage.setItem(SESSION_ROOM_KEY, roomId);
    setDisplayName(name);
    setActiveRoomId(roomId);
  };

  const handleSelectRoom = (roomId: string) => {
    sessionStorage.setItem(SESSION_ROOM_KEY, roomId);
    setActiveRoomId(roomId);
  };

  const handleCreateRoom = async (name: string) => {
    const created = await createRoom(name);
    setRooms((prev) =>
      prev.some((r) => r.id === created.id) ? prev : [...prev, created],
    );
    handleSelectRoom(created.id);
  };

  const handleChangeName = () => {
    sessionStorage.removeItem(SESSION_NAME_KEY);
    setDisplayName(null);
  };

  if (!displayName || !activeRoomId) {
    return (
      <DisplayNameGate
        rooms={rooms}
        isLoadingRooms={isLoadingRooms}
        roomsError={roomsError}
        initialName={displayName ?? ''}
        initialRoomId={activeRoomId}
        isNightShift={isNightShift}
        onToggleNightShift={toggleNightShift}
        fontSize={fontSize}
        onSelectFontSize={setFontSize}
        onRetryLoadRooms={() => void loadRooms()}
        onJoin={handleJoin}
      />
    );
  }

  const activeRoom = rooms.find((r) => r.id === activeRoomId);

  return (
    <div className="flex h-screen w-screen overflow-hidden chat-canvas-bg transition-colors">
      <RoomSidebar
        rooms={rooms}
        activeRoomId={activeRoomId}
        displayName={displayName}
        isOpenDesktop={isDesktopSidebarOpen}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onSelectRoom={handleSelectRoom}
        onCreateRoom={handleCreateRoom}
        onRefreshRooms={() => void loadRooms()}
        onChangeName={handleChangeName}
      />

      <main className="flex flex-1 flex-col min-w-0">
        <ChatHeader
          room={activeRoom}
          connectionStatus={connectionStatus}
          isDesktopSidebarOpen={isDesktopSidebarOpen}
          onToggleDesktopSidebar={toggleDesktopSidebar}
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={toggleRightPanel}
          isNightShift={isNightShift}
          onToggleNightShift={toggleNightShift}
          fontSize={fontSize}
          onSelectFontSize={setFontSize}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          onReconnectNow={reconnectNow}
        />

        <MessageList
          roomId={activeRoomId}
          messages={messages}
          currentDisplayName={displayName}
          isLoadingHistory={isLoadingHistory}
          historyError={historyError}
          scrollToBottomTrigger={scrollToBottomTrigger}
          onRetry={retryMessage}
          onDismissFailed={dismissFailedMessage}
        />

        <MessageComposer
          roomId={activeRoomId}
          onSend={(html, image) => {
            sendMessage({ html, image });
            setScrollToBottomTrigger((n) => n + 1);
          }}
        />
      </main>

      <RoomDetailsPanel
        room={activeRoom}
        messages={messages}
        isOpen={isRightPanelOpen}
        isNightShift={isNightShift}
        themeColor={themeColor}
        chatBg={chatBg}
        onClose={() => setIsRightPanelOpen(false)}
        onSelectRoomThemePreset={(presetId) =>
          applyRoomThemePreset(activeRoomId, presetId)
        }
      />
    </div>
  );
}

export default App;
