import React, { useState, useRef, useCallback } from 'react';
import Select from 'react-select';

/**
 * SmartSelect wraps react-select to provide reliable viewport-aware auto-placement.
 * When there is not enough vertical space below the input, it automatically flips to 'top',
 * and dynamic maxMenuHeight guarantees that options are never cut off by the viewport edge.
 */
const SmartSelect = React.forwardRef((props, ref) => {
  const {
    menuPlacement: _ignorePlacement,
    maxMenuHeight: propMaxHeight = 300,
    minSpaceThreshold = 280,
    onMenuOpen,
    styles,
    ...restProps
  } = props;

  const [placement, setPlacement] = useState('bottom');
  const [maxHeight, setMaxHeight] = useState(propMaxHeight);
  const containerRef = useRef(null);

  const calculatePlacement = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

    // Decide whether to place on top or bottom:
    // If space below is less than threshold (e.g. 280px) and space above is greater,
    // or if space below is cramped (< 180px) and space above has more room.
    let chosen = 'bottom';
    if ((spaceBelow < minSpaceThreshold && spaceAbove > spaceBelow) || (spaceBelow < 180 && spaceAbove >= 180)) {
      chosen = 'top';
    } else {
      chosen = 'bottom';
    }

    const availableSpace = chosen === 'top' ? spaceAbove : spaceBelow;
    // Ensure menu fits within viewport with safety padding of 16px
    const computedMaxHeight = Math.max(140, Math.min(propMaxHeight, Math.floor(availableSpace - 16)));

    setPlacement(chosen);
    setMaxHeight(computedMaxHeight);
  }, [minSpaceThreshold, propMaxHeight]);

  const handleMouseDownCapture = useCallback(() => {
    calculatePlacement();
  }, [calculatePlacement]);

  const handleMenuOpen = useCallback(() => {
    calculatePlacement();
    if (onMenuOpen) {
      onMenuOpen();
    }
  }, [calculatePlacement, onMenuOpen]);

  const handleFocusCapture = useCallback(() => {
    calculatePlacement();
  }, [calculatePlacement]);

  // Merge styles with menuPortal z-index guarantee
  const mergedStyles = {
    ...styles,
    menuPortal: (base) => ({
      ...base,
      zIndex: 99999,
      ...(styles?.menuPortal ? styles.menuPortal(base) : {}),
    }),
  };

  return (
    <div
      ref={containerRef}
      onMouseDownCapture={handleMouseDownCapture}
      onFocusCapture={handleFocusCapture}
      className="w-full"
    >
      <Select
        {...restProps}
        ref={ref}
        styles={mergedStyles}
        menuPlacement={placement}
        maxMenuHeight={maxHeight}
        menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
        menuPosition="fixed"
        onMenuOpen={handleMenuOpen}
      />
    </div>
  );
});

SmartSelect.displayName = 'SmartSelect';

export default SmartSelect;
