import React, { useState, useRef } from "react";
import { searchAddress } from "../../api/OpenStreetMap";
function get3character(address){
  // Tách thành các từ, lọc chỉ lấy chữ cái
const words = address.split(' ')
                    .filter(word => /[a-zA-ZÀ-ỹ]/.test(word))
                    .map(word => word.replace(/[^a-zA-ZÀ-ỹ]/g, ''))
                    .filter(word => word.length > 0);

// Lấy 3 chữ cái đầu từ các từ
const firstThreeCharsFromWords = words.slice(0, 3)
                                    .map(word => word.charAt(0))
                                    .join('');
  return firstThreeCharsFromWords.toUpperCase();
                                  }
export default function SearchSuggestAddress({placeholderinput,className,styleInputMain,onAddressSelect=null}) {
  const styleInputdefault = {
            width:"100%",
            padding: "8px 10px",
            fontSize: "1em",
            borderRadius: 4,
            border: "1px solid #ccc",
          }
    
    const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const timeoutRef = useRef(null);

  // Xử lý gõ địa chỉ với debounce
  const handleInput = (e) => {
    const input = e.target.value;
    setQuery(input);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    if (input.length < 2) {
      setSuggestions([]);
      return;
    }

    // Debounce 600ms
    timeoutRef.current = setTimeout(async () => {
        
        
      try {
        const results = await searchAddress(input);
        setSuggestions(results || []);
        
        
      } catch (err) {
        console.error("Lỗi tìm địa chỉ OpenStreetMap:", err);
      }
    }, 600);
  };

  // Khi chọn gợi ý
  const handleSelect = async (item) => {
    setQuery(item.display_name);
    setSuggestions([]);
    if (onAddressSelect) {
      onAddressSelect({
        lat: Number(item.lat),
        lng: Number(item.lon),
        address: item.display_name,
        name: get3character(item.display_name),
      });
    }
  };

  return (
      <div className={className}
        style={{
        position:"relative",
          zIndex: 10,
          background: "white",
          width:"auto",
          borderRadius: 8,
          boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
        }}
      >
        <input
          type="text"
          value={query}
          onChange={handleInput}
          placeholder={placeholderinput}
          style={{...styleInputdefault,styleInputMain}}
        />
        {suggestions.length > 0 && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              background: "#fff",
              border: "1px solid #ccc",
              borderTop: "none",
              maxHeight: 200,
              overflowY: "auto",
              boxShadow: "0 4px 8px rgba(0,0,0,0.1)",
            }}
          >
            {suggestions.map((s) => (
              <div
                key={s.place_id || s.osm_id}
                onClick={() => handleSelect(s)}
                style={{
                  padding: 10,
                  cursor: "pointer",
                  borderBottom: "1px solid #eee",
                }}
                onMouseDown={(e) => e.preventDefault()} // Giữ input không mất focus
              >
                {s.display_name}
              </div>
            ))}
          </div>
        )}
      </div>

  );
}
