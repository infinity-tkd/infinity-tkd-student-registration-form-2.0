import { useEffect, useRef, useState } from "react";
import { CaretDown, Check, MagnifyingGlass } from "@phosphor-icons/react";
import Modal from "./Modal";
import { interfaceCopy } from "../data/interface";
import { useMediaQuery } from "../hooks/useMediaQuery";

const fold = (text) => text.trim().toLocaleLowerCase();

export default function SearchableSelect({
  id,
  label,
  value,
  options = [],
  onChange,
  onBlur,
  disabled = false,
  required = false,
  lang = "en",
  getLabel = (option) => option,
  allowCustomValue = false,
  error,
  describedBy,
  maxLength = 240,
}) {
  // Touch devices get a full-height list; opening it never raises the keyboard.
  const touch = useMediaQuery("(pointer: coarse)");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const listRef = useRef(null);
  const triggerRef = useRef(null);
  const copy = interfaceCopy[lang];
  const expanded = open && !disabled;
  const search = fold(query);
  const filtered = options.filter((option) =>
    `${option} ${getLabel(option)}`.toLocaleLowerCase().includes(search),
  );
  const findExact = (text) =>
    options.find(
      (option) =>
        fold(option) === fold(text) || fold(getLabel(option)) === fold(text),
    );
  const custom = allowCustomValue && search && !findExact(query);
  const items = custom ? [query.trim(), ...filtered] : filtered;

  const show = () => {
    setOpen(true);
    setQuery("");
    setActive(-1);
  };
  const hide = () => {
    setOpen(false);
    setQuery("");
    setActive(-1);
  };
  const select = (option) => {
    if (option !== value) onChange(option);
  };
  const choose = (option) => {
    select(option);
    hide();
    if (touch) triggerRef.current?.focus({ preventScroll: true });
  };

  // Show the current choice when the list opens.
  useEffect(() => {
    if (!expanded) return;
    const frame = requestAnimationFrame(() => {
      const list = listRef.current;
      const selected = list?.querySelector('[aria-selected="true"]');
      if (!selected) return;
      const listRect = list.getBoundingClientRect();
      const rect = selected.getBoundingClientRect();
      list.scrollTop +=
        rect.top - listRect.top - (listRect.height - rect.height) / 2;
    });
    return () => cancelAnimationFrame(frame);
  }, [expanded]);

  useEffect(() => {
    const list = listRef.current;
    const option = list?.querySelector(`[data-index="${active}"]`);
    if (!open || !option) return;
    const listRect = list.getBoundingClientRect();
    const optionRect = option.getBoundingClientRect();
    if (optionRect.top < listRect.top)
      list.scrollTop += optionRect.top - listRect.top;
    else if (optionRect.bottom > listRect.bottom)
      list.scrollTop += optionRect.bottom - listRect.bottom;
  }, [open, active]);

  // Keep the touch list above the on-screen keyboard.
  useEffect(() => {
    if (!expanded || !touch || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const dialog = listRef.current?.closest("dialog");
    const fit = () => {
      if (!dialog || viewport.scale > 1.01) return;
      dialog.style.setProperty("--sheet-height", `${viewport.height}px`);
      dialog.style.setProperty("--sheet-top", `${viewport.offsetTop}px`);
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [expanded, touch]);

  const handleKeyDown = (event) => {
    if (event.key === "Escape" && !touch) {
      if (open) event.stopPropagation();
      hide();
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (items.length)
        setActive((index) =>
          event.key === "ArrowDown"
            ? (index + 1) % items.length
            : index <= 0
              ? items.length - 1
              : index - 1,
        );
    }
    if (event.key === "Enter" && (open || touch)) {
      event.preventDefault();
      const exact = search && findExact(query);
      if (items[active]) choose(items[active]);
      else if (exact) choose(exact);
      else if (search && items.length && (items.length === 1 || custom))
        choose(items[0]);
    }
  };

  const listbox = (
    <ul
      ref={listRef}
      id={`${id}-listbox`}
      role="listbox"
      tabIndex={-1}
      aria-label={label || copy.select}
    >
      {items.map((option, index) => (
        <li
          key={option}
          id={`${id}-option-${index}`}
          role="option"
          aria-selected={value === option}
          data-index={index}
          className={`select-option ${active === index ? "highlighted" : ""} ${value === option ? "selected" : ""}`}
          onClick={() => choose(option)}
          onPointerMove={(event) => {
            if (event.pointerType === "mouse") setActive(index);
          }}
        >
          <span>
            {custom && index === 0
              ? `${copy.custom} “${option}”`
              : getLabel(option)}
          </span>
          {value === option && (
            <Check size={17} weight="bold" aria-hidden="true" />
          )}
        </li>
      ))}
      {!items.length && (
        <li className="select-empty" role="presentation">
          {copy.noResults}
        </li>
      )}
    </ul>
  );
  const comboboxProps = {
    role: "combobox",
    "aria-expanded": expanded,
    "aria-controls": expanded ? `${id}-listbox` : undefined,
  };
  const searchProps = {
    ...comboboxProps,
    type: "text",
    value: query,
    autoComplete: "off",
    autoCorrect: "off",
    spellCheck: false,
    enterKeyHint: "done",
    maxLength,
    "aria-autocomplete": "list",
    "aria-activedescendant":
      open && active >= 0 && items[active]
        ? `${id}-option-${active}`
        : undefined,
    onKeyDown: handleKeyDown,
  };

  if (touch)
    return (
      <div className="combobox">
        <button
          {...comboboxProps}
          ref={triggerRef}
          id={id}
          type="button"
          className={`form-input combobox-trigger ${value ? "" : "is-empty"}`}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-required={required}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          onClick={show}
        >
          {value ? getLabel(value) : copy.select}
        </button>
        <CaretDown className="select-caret" size={15} aria-hidden="true" />
        {expanded && (
          <Modal
            title={label}
            className="select-sheet"
            closeLabel={copy.close}
            onClose={() => {
              hide();
              triggerRef.current?.focus({ preventScroll: true });
              onBlur?.();
            }}
          >
            <div className="sheet-search">
              <MagnifyingGlass size={18} aria-hidden="true" />
              <input
                {...searchProps}
                aria-label={copy.search}
                placeholder={copy.search}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(-1);
                }}
              />
            </div>
            {listbox}
          </Modal>
        )}
      </div>
    );

  return (
    <div
      className={`combobox ${expanded ? "is-open" : ""}`}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        if (open && search) {
          const exact = findExact(query);
          if (exact) select(exact);
          // Text that still matches listed options is an unfinished search.
          else if (allowCustomValue && !filtered.length) select(query.trim());
        }
        hide();
        onBlur?.(event);
      }}
    >
      <input
        {...searchProps}
        id={id}
        name={id}
        className="form-input combobox-input"
        value={expanded ? query : value ? getLabel(value) : ""}
        placeholder={
          expanded ? (value ? getLabel(value) : copy.search) : copy.select
        }
        disabled={disabled}
        aria-required={required}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        onClick={() => {
          if (!open) show();
        }}
        onChange={(event) => {
          const text = event.target.value;
          // Browser autofill writes to fields that are not focused.
          if (document.activeElement !== event.target) {
            const exact = findExact(text);
            if (exact) select(exact);
            else if (allowCustomValue && text.trim()) select(text.trim());
            return;
          }
          setQuery(text);
          setActive(-1);
          setOpen(true);
        }}
      />
      <CaretDown className="select-caret" size={15} aria-hidden="true" />
      {expanded && (
        // Keep focus in the search box. Cancelling pointerdown here would also
        // cancel the click that follows a touch in WebKit.
        <div
          className="select-menu"
          onMouseDown={(event) => event.preventDefault()}
        >
          {listbox}
        </div>
      )}
    </div>
  );
}
