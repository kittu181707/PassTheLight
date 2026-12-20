import { useEffect, useId, useRef, useState } from "react";
import { placeName, type City } from "@ptl/shared";
import { MapPin, ChevronDown, X } from "lucide-react";
import { nearby } from "./cities";
import { loadCities } from "./loadCities";
import "./styles/picker.css";
const label = (c: City) =>
  [c.name, c.region, c.country].filter(Boolean).join(", ");
export function CityPicker({
  city,
  onChange,
}: {
  city?: City;
  onChange: (city?: City) => void;
}) {
  const id = useId(),
    list = id + "-list",
    dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [village, setVillage] = useState(""),
    [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [rows, setRows] = useState<City[]>(),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const loading = loadCities();
    void loading.catch(() => {
      if (active) fail(true);
    });
    const timer = setTimeout(() => {
      void loading
        .then((find) => (active ? find(query) : undefined))
        .then((results) => {
          if (active) {
            setLoaded(true);
            setRows(results);
          }
        })
        .catch(() => {
          if (active) fail(true);
        });
    }, 80);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open, attempt, village]);
  function reset(text: string) {
    setQuery(text);
    setIndex(0);
    setRows(undefined);
    fail(false);
  }
  function start() {
    reset(city?.name ?? "");
    setVillage("");
    setOpen(true);
    dialog.current!.showModal();
    input.current!.focus();
    input.current!.select();
  }
  function choose(c: City) {
    onChange(village ? nearby(village, c) : c);
    dialog.current!.close();
  }
  const valid = placeName.safeParse(query).success;
  const missing = rows?.length === 0;
  return (
    <div className="picker">
      <span id={id + "-label"}>Your city</span>
      <button
        type="button"
        className="field placeTrigger"
        aria-labelledby={id + "-label " + id + "-value"}
        aria-haspopup="dialog"
        onClick={start}
      >
        <MapPin size={18} />
        <span id={id + "-value"}>
          {city ? label(city) : "Search for your city"}
        </span>
        <ChevronDown size={17} />
      </button>
      <dialog
        className="placeDialog"
        ref={dialog}
        aria-labelledby={id + "-title"}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="placeBody">
          <div className="placeTop">
            <label id={id + "-title"} htmlFor={id}>
              {village
                ? "Pick the nearest bigger place"
                : "Your city or village"}
            </label>
            <button
              type="button"
              aria-label="Close places"
              onClick={() => dialog.current!.close()}
            >
              <X size={18} />
            </button>
          </div>
          {village && (
            <small id={id + "-help"}>
              We use it to draw the route on the globe.
            </small>
          )}
          <input
            id={id}
            ref={input}
            maxLength={80}
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={list}
            aria-describedby={village ? id + "-help" : undefined}
            aria-activedescendant={rows?.[index] ? list + index : undefined}
            autoComplete="off"
            placeholder={
              village ? "Search nearby places" : "Search for your city"
            }
            value={query}
            onChange={(e) => reset(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                dialog.current!.close();
              }
              if (e.key === "Enter") {
                e.preventDefault();
                if (rows?.[index]) choose(rows[index]!);
              }
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                setIndex(
                  Math.max(
                    0,
                    Math.min(
                      (rows?.length ?? 0) - 1,
                      index + (e.key === "ArrowUp" ? -1 : 1),
                    ),
                  ),
                );
              }
            }}
          />
          <div role="status">
            {failed
              ? "Couldn’t load places."
              : !rows
                ? loaded
                  ? "Searching…"
                  : "Loading places…"
                : missing
                  ? village
                    ? "Try another nearby city."
                    : "No match. We can keep your place name."
                  : ""}
          </div>
          {failed && (
            <button
              type="button"
              onClick={() => {
                fail(false);
                retry(attempt + 1);
                input.current!.focus();
              }}
            >
              Retry
            </button>
          )}
          <div
            className="placeRows"
            id={list}
            role="listbox"
            aria-label="Places"
          >
            {rows?.map((c, i) => (
              <div
                key={i}
                role="option"
                id={list + i}
                aria-selected={i === index}
                title={label(c)}
                onClick={() => choose(c)}
              >
                <span>{c.name}, </span>
                <small>
                  {[c.region, c.country].filter(Boolean).join(", ")}
                </small>
              </div>
            ))}
          </div>
          {village ? (
            <button
              type="button"
              className="placeAction"
              onClick={() => {
                reset(village);
                setVillage("");
                input.current!.focus();
              }}
            >
              Edit “{village}”
            </button>
          ) : (
            !failed && (
              <button
                className="placeAction"
                type="button"
                disabled={!valid}
                onClick={() => {
                  setVillage(query.trim());
                  reset("");
                  input.current!.focus();
                }}
              >
                {query && !valid
                  ? "Enter a valid place name"
                  : missing
                    ? "Pick the nearest bigger place"
                    : "My place isn't listed"}
              </button>
            )
          )}
          {!village && missing && valid && (
            <small>We use it to draw the route on the globe.</small>
          )}
        </div>
      </dialog>
    </div>
  );
}
