import { Drawer } from "vaul";
import { X } from "lucide-react";
import { useBodyScrollLock } from "../../lib/useBodyScrollLock";

export default function VaulDrawer({
  open,
  onOpenChange,
  children,
  title,
  description,
  maxHeight = "max-h-[88vh]",
  hideCloseButton = false
}) {
  /* vaul is supposed to lock background scroll itself, but measured against
     this app it does not — with a drawer open the page behind still scrolled
     (body stayed `position: relative`). Locking explicitly here fixes every
     VaulDrawer-based sheet at once (address picker, quick view, etc.). */
  useBodyScrollLock(Boolean(open));

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/40 z-[60] transition-opacity duration-300 ease-out" />
        <Drawer.Content
          className={`bg-surface flex flex-col rounded-t-[28px] fixed bottom-0 left-0 right-0 z-[60] max-w-md mx-auto outline-none shadow-[0_-8px_40px_rgba(0,0,0,0.18)] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${maxHeight}`}
        >
          {/* Top handle pill */}
          {/* The iOS grabber: 36 × 5, a third-strength grey. */}
          <div className="w-full pt-[6px] pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none select-none">
            <div className="w-9 h-[5px] shrink-0 rounded-full bg-[rgba(127,127,127,0.4)]" />
          </div>

          <div className="p-5 flex-1 overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between">
              <div>
                {title && (
                  <Drawer.Title className="text-[17px] font-semibold text-content">
                    {title}
                  </Drawer.Title>
                )}
                {description && (
                  <Drawer.Description className="text-[13px] text-content-muted mb-3">
                    {description}
                  </Drawer.Description>
                )}
              </div>
              {!hideCloseButton && (
                <Drawer.Close asChild>
                  <button
                    type="button"
                    className="w-[30px] h-[30px] flex items-center justify-center rounded-full bg-[rgba(118,118,128,0.12)] text-content-muted -mr-1 -mt-1 dark:bg-[rgba(118,118,128,0.24)]"
                    aria-label="Close"
                  >
                    <X className="w-[14px] h-[14px] stroke-[3]" />
                  </button>
                </Drawer.Close>
              )}
            </div>
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
