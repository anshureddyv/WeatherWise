"use strict";

const $ = (id) => document.getElementById(id);
const state = { data: null, unit: "C", mode: "everyday", selectedHour: 0, hourlyStart: 0, chart: null, map: null, marker: null, deferredInstall: null, lastQuery: "" };

function xhrGet(url, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = timeout;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.onload = () => {
      let body;
      try { body = JSON.parse(xhr.responseText); }
      catch { reject(new Error("The server returned an unreadable response.")); return; }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body?.error?.message || body?.message || `Request failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Network error. Check your connection and try again."));
    xhr.ontimeout = () => reject(new Error("The request took too long. Please try again."));
    xhr.send();
  });
}

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
}
function setStatus(message, error = false) { $("status").textContent = message; $("status").classList.toggle("error", error); }
function unitValue(c) { return state.unit === "C" ? Math.round(c) : Math.round(c * 9 / 5 + 32); }
function unitLabel() { return state.unit === "C" ? "°C" : "°F"; }
function windValue(kph) { return `${Math.round(kph * 10) / 10} km/h`; }
function safeText(value, fallback = "—") { return value === undefined || value === null || value === "" ? fallback : value; }
function timeLabel(value) { return value ? value.split(" ")[1] : "—"; }
function dateLabel(date) { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); }
function currentHourIndex(data) {
  const current = data.location.localtime;
  const date = current.split(" ")[0];
  const hour = Number(current.split(" ")[1].split(":")[0]);
  const hours = data.forecast.forecastday.flatMap(d => d.hour);
  let index = hours.findIndex(h => h.time.startsWith(`${date} ${String(hour).padStart(2,"0")}:`));
  return index < 0 ? 0 : index;
}
async function fetchWeather(query, options = {}) {
  const label = options.label || query;
  setStatus(`Loading weather for ${label}…`);
  try {
    const data = await xhrGet(`/api/weather?q=${encodeURIComponent(query)}`);
    if (!data.location || !data.current || !data.forecast) throw new Error("The weather provider returned incomplete data.");
    state.data = data; state.lastQuery = query; state.selectedHour = currentHourIndex(data);
    renderAll();
    setStatus(`Weather loaded for ${data.location.name}.`);
    $("updated-label").textContent = `Updated ${new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
    localStorage.setItem("weatherwise-last", JSON.stringify({savedAt:Date.now(), query, data}));
    if (options.fromMap && state.marker) state.marker.bindPopup(`${data.location.name}: ${unitValue(data.current.temp_c)}${unitLabel()} · ${data.current.condition.text}`).openPopup();
    return data;
  } catch (error) {
    setStatus(error.message, true); toast(error.message);
    throw error;
  }
}
function renderAll() {
  renderCurrent(); renderHourly(); renderDays(); renderAlerts(); renderMode(); renderDecision(); updateMapMarker();
}
function renderCurrent() {
  const d=state.data, c=d.current, loc=d.location, astro=d.forecast.forecastday[0].astro;
  $("place-name").textContent=`${loc.name}, ${loc.country}`;
  $("place-meta").textContent=`${loc.region || loc.country} · ${loc.lat.toFixed(2)}, ${loc.lon.toFixed(2)}`;
  $("current-temp").textContent=unitValue(c.temp_c); $("temp-unit").textContent=unitLabel();
  $("condition").textContent=c.condition.text; $("current-icon").src="https:"+c.condition.icon; $("current-icon").alt=c.condition.text;
  $("feels-like").textContent=`Feels like ${unitValue(c.feelslike_c)}${unitLabel()}`;
  $("humidity").textContent=`${c.humidity}%`; $("wind").textContent=windValue(c.wind_kph); $("wind-dir").textContent=`${c.wind_dir} direction`;
  $("pressure").textContent=`${Math.round(c.pressure_mb)} mb`; $("uv").textContent=c.uv; $("uv-label").textContent=uvText(c.uv);
  const aqi=c.air_quality?.["us-epa-index"]; $("aqi").textContent=aqi ? `${aqi}/6` : "N/A"; $("aqi-label").textContent=aqi ? aqiText(aqi) : "Not supplied";
  const hour = findSelectedHour(); $("rain-now").textContent=`${hour?.chance_of_rain ?? 0}%`;
  $("sunrise").textContent=astro.sunrise; $("sunset").textContent=astro.sunset;
  $("local-time").textContent=loc.localtime.split(" ")[1];
  document.body.classList.remove("weather-rain","weather-sun","weather-cloud","weather-snow","night");
  const condition=c.condition.text.toLowerCase();
  if (Number(loc.localtime.split(" ")[1].split(":")[0])>=19 || Number(loc.localtime.split(" ")[1].split(":")[0])<6) document.body.classList.add("night");
  else if(condition.includes("rain")||condition.includes("drizzle")||condition.includes("thunder"))document.body.classList.add("weather-rain");
  else if(condition.includes("snow")||condition.includes("sleet")||condition.includes("ice"))document.body.classList.add("weather-snow");
  else if(condition.includes("cloud")||condition.includes("overcast")||condition.includes("mist"))document.body.classList.add("weather-cloud");
  else document.body.classList.add("weather-sun");
}
function uvText(v){return v<=2?"Low":v<=5?"Moderate":v<=7?"High":v<=10?"Very high":"Extreme"}
function aqiText(v){return ["","Good","Moderate","Unhealthy for sensitive groups","Unhealthy","Very unhealthy","Hazardous"][v]||"Unknown"}
function findSelectedHour(){if(!state.data)return null;const all=state.data.forecast.forecastday.flatMap(d=>d.hour);return all[state.selectedHour]||all[0]}
function nextHours(){if(!state.data)return[];const all=state.data.forecast.forecastday.flatMap(d=>d.hour);return all.slice(state.selectedHour,state.selectedHour+24)}
function renderHourly(){
  const hours=nextHours(); const list=$("hourly-list");
  if(!hours.length)return;
  state.hourlyStart = state.selectedHour;
  $("hour-slider").max=Math.max(0,Math.min(23,hours.length-1));$("hour-slider").value=0;$("hour-slider").disabled=false;
  list.innerHTML=hours.slice(0,8).map((h,i)=>`<div class="hour-card ${i===0?"selected":""}" data-hour="${i}"><small>${i===0?"Now":timeLabel(h.time)}</small><img src="https:${h.condition.icon}" alt="${h.condition.text}"><strong>${unitValue(h.temp_c)}${unitLabel()}</strong><em>☂ ${h.chance_of_rain}%</em></div>`).join("");
  list.querySelectorAll(".hour-card").forEach(card=>card.addEventListener("click",()=>selectHour(Number(card.dataset.hour))));
  selectHour(0);
}
function selectHour(index){
  const hours=nextHours();if(!hours[index])return;
  state.selectedHour=state.hourlyStart+index;$("hour-slider").value=index;
  document.querySelectorAll(".hour-card").forEach(c=>c.classList.toggle("selected",Number(c.dataset.hour)===index));
  const h=hours[index];$("selected-hour-temp").textContent=`${unitValue(h.temp_c)}${unitLabel()}`;$("selected-hour-time").textContent=h.time;
  $("hour-detail").textContent=`${h.condition.text} · Feels like ${unitValue(h.feelslike_c)}${unitLabel()} · Rain chance ${h.chance_of_rain}% · Wind ${windValue(h.wind_kph)} · Humidity ${h.humidity}%`;
  renderDecision();
}
function renderDays(){
  $("forecast-days").innerHTML=state.data.forecast.forecastday.map((d,i)=>`<article class="day-card"><h3>${i===0?"Today":dateLabel(d.date)}</h3><img src="https:${d.day.condition.icon}" alt="${d.day.condition.text}"><p>${d.day.condition.text}</p><div class="day-temps">${unitValue(d.day.maxtemp_c)}° <span>${unitValue(d.day.mintemp_c)}°</span></div><span class="rain-label">☂ ${d.day.daily_chance_of_rain}% rain</span></article>`).join("");
}
function renderAlerts(){
  const alerts=state.data.alerts?.alert||[];
  $("alerts-list").innerHTML=alerts.length?alerts.map(a=>`<article class="alert-card"><strong>${escapeHTML(a.headline||a.event||"Weather alert")}</strong><p>${escapeHTML((a.desc||a.instruction||"Follow local authority guidance.").slice(0,550))}</p><small>${escapeHTML(a.severity||"Severity not specified")} · ${escapeHTML(a.effective||"Effective time unavailable")}</small></article>`).join(""):'<div class="no-alert">✓ No weather alerts were supplied by the provider for this location.</div>';
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function decisionFor(activity,h,mode=state.mode){
  const rain=h.chance_of_rain??0, wind=h.wind_kph??0, temp=h.temp_c??20, uv=h.uv??0, humidity=h.humidity??50, aqi=h.air_quality?.["us-epa-index"]??state.data.current.air_quality?.["us-epa-index"]??null;
  let score=100, reasons=[], advice=[];
  const penalty=(n,why)=>{score-=n;reasons.push(why)};
  if(activity==="run"||activity==="walk"||activity==="event"){
    if(rain>=70)penalty(35,"High chance of rain");else if(rain>=40)penalty(18,"Some chance of rain");
    if(wind>35)penalty(25,"Strong wind");else if(wind>22)penalty(12,"Breezy conditions");
    if(temp>34)penalty(25,"High temperature");else if(temp>30)penalty(12,"Warm conditions");else if(temp<8)penalty(12,"Cold conditions");
    if(uv>=8)penalty(18,"Very high UV exposure");else if(uv>=6)penalty(9,"High UV exposure");
    if(aqi>=4)penalty(25,"Poor air quality");else if(aqi===3)penalty(12,"Sensitive groups should take care");
  } else if(activity==="dry"){
    if(rain>=30)penalty(45,"Rain may interrupt drying");if(humidity>75)penalty(25,"High humidity slows drying");if(wind>35)penalty(15,"Strong wind may disturb laundry");if(temp<12)penalty(10,"Cool conditions slow drying");
  } else if(activity==="bike"){
    if(rain>=50)penalty(35,"Rain can reduce visibility and grip");else if(rain>=25)penalty(16,"Possible wet roads");if(wind>30)penalty(25,"Strong crosswinds");else if(wind>20)penalty(12,"Breezy ride");if(temp>36||temp<5)penalty(15,"Temperature may be uncomfortable");
  } else if(activity==="water"){
    const day=state.data.forecast.forecastday[0].day;
    if(rain>=50)penalty(45,"Rain is likely soon");else if(rain>=25)penalty(20,"Rain may provide some watering");
    if(humidity>75)penalty(15,"High humidity means soil may dry more slowly");
    if(temp>32&&rain<20){score+=5;reasons.push("Warm, dry conditions may increase plant water needs");}
    if(day.totalprecip_mm>3)penalty(20,"Forecast rainfall may already supply moisture");
  }
  if(mode==="farmer"&&activity==="water"){advice.push("Check soil moisture at root level before irrigating.");}
  if(mode==="event"){advice.push("Keep a covered backup space and communicate a weather update time.");}
  score=Math.max(0,Math.min(100,Math.round(score)));
  if(!reasons.length)reasons.push("No major weather limitations detected in the selected forecast.");
  let verdict=score>=80?"Looks good":score>=55?"Use caution":"Better to rethink";
  if(activity==="water"&&score<55)advice.push("Delay irrigation if rain is expected; avoid waterlogging.");
  if(activity==="run"||activity==="walk")advice.push("Carry water and adjust intensity to how you feel.");
  if(activity==="bike")advice.push("Use lights and protective gear; check local road conditions.");
  if(activity==="dry")advice.push("Bring clothes indoors if showers develop.");
  if(!advice.length)advice.push("Recheck the forecast before you leave; conditions can change.");
  return {score,verdict,reasons,advice};
}
function renderDecision(){
  if(!state.data)return;const h=findSelectedHour();if(!h)return;
  const result=decisionFor($("activity-select").value,h);
  $("score-value").textContent=result.score;$("score-verdict").textContent=result.verdict;
  $("score-context").textContent=`For ${h.time.split(" ")[1]} · ${h.condition.text}`;
  $("score-ring").style.background=`conic-gradient(var(--mint) ${result.score*3.6}deg,rgba(255,255,255,.1) 0deg)`;
  $("decision-reasons").innerHTML=result.reasons.map(r=>`<span class="reason-chip">${escapeHTML(r)}</span>`).join("");
  $("suggestion").textContent=result.advice.join(" ");
}
function renderMode(){
  const d=state.data,day=d.forecast.forecastday[0].day,astro=d.forecast.forecastday[0].astro,c=d.current;
  const content=$("mode-content");
  const sets={
    everyday:{eyebrow:"EVERYDAY MODE",title:"Your day, at a glance",cards:[["Outside now",`${c.condition.text}, ${unitValue(c.temp_c)}${unitLabel()}.`,`Feels like ${unitValue(c.feelslike_c)}${unitLabel()}.`],["Plan ahead",`${day.daily_chance_of_rain}% chance of rain`,`Keep an eye on the hourly forecast before heading out.`],["Sun protection",`UV ${c.uv} · ${uvText(c.uv)}`,"Use shade and sunscreen when UV is high."]]},
    farmer:{eyebrow:"FARMER MODE",title:"Field conditions & irrigation cues",cards:[["Rainfall outlook",`${day.totalprecip_mm} mm expected`,`Daily rain probability: ${day.daily_chance_of_rain}%. Verify local field conditions.`],["Crop environment",`${c.humidity}% humidity · ${unitValue(c.temp_c)}${unitLabel()}`,"Use crop-specific thresholds; humidity alone does not diagnose disease risk."],["Field work",`${windValue(c.wind_kph)} wind · UV ${c.uv}`,"Consider wind and UV when scheduling spraying or outdoor work; follow product labels."]]},
    event:{eyebrow:"EVENT PLANNER MODE",title:"Is the outdoors event-ready?",cards:[["Rain risk",`${day.daily_chance_of_rain}% chance`,`Have a tent or indoor backup if rain risk is elevated.`],["Comfort",`${unitValue(day.maxtemp_c)}° / ${unitValue(day.mintemp_c)}°`,`Plan shade, water and suitable clothing for guests.`],["Golden hours",`${astro.sunrise} sunrise · ${astro.sunset} sunset`,"Use daylight hours to plan setup and teardown."]]}
  }[state.mode];
  $("mode-eyebrow").textContent=sets.eyebrow;$("mode-title").textContent=sets.title;
  content.innerHTML=sets.cards.map(([title,value,desc])=>`<div class="insight-card"><span class="eyebrow">${title}</span><strong>${value}</strong><p>${desc}</p></div>`).join("");
}
async function compareWeather(cities){
  $("compare-status").textContent="Fetching city forecasts…";
  try{
    const results=await Promise.all(cities.map(city=>xhrGet(`/api/weather?q=${encodeURIComponent(city)}`)));
    const labels=Array.from({length:24},(_,i)=>`${i}:00`);
    const datasets=results.map(d=>{const hours=d.forecast.forecastday.flatMap(x=>x.hour).slice(currentHourIndex(d),currentHourIndex(d)+24);return{label:d.location.name,data:hours.map(h=>state.unit==="C"?h.temp_c:h.temp_f),tension:.35,pointRadius:2,borderWidth:2};});
    if(state.chart)state.chart.destroy();
    state.chart=new Chart($("city-chart"),{type:"line",data:{labels,datasets},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:"index",intersect:false},plugins:{legend:{labels:{color:getComputedStyle(document.body).getPropertyValue("--text")}},tooltip:{callbacks:{label:ctx=>`${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)}${unitLabel()}`}}},scales:{x:{ticks:{color:"#9aabc0"},grid:{color:"rgba(150,170,190,.08)"}},y:{title:{display:true,text:`Temperature (${unitLabel()})`,color:"#9aabc0"},ticks:{color:"#9aabc0",callback:v=>`${v}°`},grid:{color:"rgba(150,170,190,.08)"}}}}});
    $("compare-status").textContent=`Comparing ${results.map(x=>x.location.name).join(", ")}. Values use the selected ${unitLabel()} unit.`;
  }catch(e){$("compare-status").textContent=e.message;toast(e.message);}
}
function hourScore(h){let s=100;if(h.chance_of_rain>=60)s-=35;else if(h.chance_of_rain>=35)s-=18;if(h.wind_kph>30)s-=20;if(h.temp_c>35||h.temp_c<5)s-=15;return s;}
async function planCommute(from,to){
  $("commute-results").textContent="Checking forecasts for both cities…";
  try{
    const [a,b]=await Promise.all([xhrGet(`/api/weather?q=${encodeURIComponent(from)}`),xhrGet(`/api/weather?q=${encodeURIComponent(to)}`)]);
    const ah=a.forecast.forecastday.flatMap(d=>d.hour).slice(currentHourIndex(a),currentHourIndex(a)+24);
    const bh=b.forecast.forecastday.flatMap(d=>d.hour).slice(currentHourIndex(b),currentHourIndex(b)+24);
    const windows=ah.slice(0,Math.min(12,ah.length)).map((h,i)=>({h,i,score:(hourScore(h)+hourScore(bh[i]||h))/2})).sort((x,y)=>y.score-x.score).slice(0,3);
    $("commute-results").innerHTML=`<p class="muted">${escapeHTML(a.location.name)} → ${escapeHTML(b.location.name)} · weather suitability only</p>`+windows.map(w=>`<div class="travel-result"><strong>${w.h.time.split(" ")[1]} · ${Math.round(w.score)}/100 weather score</strong><br>${escapeHTML(hSummary(w.h))} at origin; destination forecast ${escapeHTML(hSummary(bh[w.i]||w.h))}.</div>`).join("");
  }catch(e){$("commute-results").textContent=e.message;toast(e.message);}
}
function hSummary(h){return `${h.condition.text}, ${Math.round(h.temp_c)}°C, ${h.chance_of_rain}% rain, ${Math.round(h.wind_kph)} km/h wind`;}
function initMap(){
  if(!window.L){$("map-result").textContent="Map library did not load. Check your internet connection.";return;}
  state.map=L.map("weather-map").setView([17.385,78.4867],5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(state.map);
  state.map.on("click",async e=>{
    const {lat,lng}=e.latlng;$("map-result").textContent=`Loading weather at ${lat.toFixed(3)}, ${lng.toFixed(3)}…`;
    if(state.marker)state.map.removeLayer(state.marker);
    state.marker=L.marker([lat,lng]).addTo(state.map).bindPopup("Loading weather…").openPopup();
    try{await fetchWeather(`${lat},${lng}`,{fromMap:true});$("map-result").textContent=`Weather loaded for ${state.data.location.name}.`;}
    catch(err){$("map-result").textContent=err.message;}
  });
}
function updateMapMarker(){if(!state.map||!state.data)return;const l=state.data.location;if(state.marker)state.marker.setLatLng([l.lat,l.lon]);else state.marker=L.marker([l.lat,l.lon]).addTo(state.map);state.marker.bindPopup(`${escapeHTML(l.name)} · ${unitValue(state.data.current.temp_c)}${unitLabel()} · ${escapeHTML(state.data.current.condition.text)}`);state.map.setView([l.lat,l.lon],7);}
function useLocation(){
  if(!navigator.geolocation){toast("Geolocation is not supported by this browser.");return;}
  setStatus("Requesting your location…");
  navigator.geolocation.getCurrentPosition(pos=>fetchWeather(`${pos.coords.latitude},${pos.coords.longitude}`),err=>{const msg=err.code===1?"Location permission was denied. Search for a city instead.":"Could not determine your location. Try city search.";setStatus(msg,true);toast(msg);},{enableHighAccuracy:false,timeout:10000,maximumAge:300000});
}
function setUnit(unit){state.unit=unit;$("unit-c").classList.toggle("active",unit==="C");$("unit-f").classList.toggle("active",unit==="F");$("unit-c").setAttribute("aria-pressed",String(unit==="C"));$("unit-f").setAttribute("aria-pressed",String(unit==="F"));if(state.data)renderAll();if(state.chart){const cities=[...state.chart.data.datasets.map(x=>x.label)];compareWeather(cities);}}
function bindEvents(){
  $("search-form").addEventListener("submit",e=>{e.preventDefault();const q=$("city-search").value.trim();if(q)fetchWeather(q);});
  $("location-btn").addEventListener("click",useLocation);
  $("unit-c").addEventListener("click",()=>setUnit("C"));$("unit-f").addEventListener("click",()=>setUnit("F"));
  $("theme-btn").addEventListener("click",()=>document.body.classList.toggle("light"));
  $("activity-select").addEventListener("change",renderDecision);
  $("hour-slider").addEventListener("input",e=>selectHour(Number(e.target.value)));
  document.querySelectorAll(".mode").forEach(btn=>btn.addEventListener("click",()=>{state.mode=btn.dataset.mode;document.querySelectorAll(".mode").forEach(b=>b.classList.toggle("active",b===btn));if(state.data){renderMode();renderDecision();}}));
  $("commute-form").addEventListener("submit",e=>{e.preventDefault();planCommute($("from-city").value.trim(),$("to-city").value.trim());});
  $("compare-form").addEventListener("submit",e=>{e.preventDefault();const cities=[$("compare-one").value.trim(),$("compare-two").value.trim(),$("compare-three").value.trim()].filter(Boolean);compareWeather(cities);});
  $("install-btn").addEventListener("click",async()=>{if(state.deferredInstall){state.deferredInstall.prompt();await state.deferredInstall.userChoice;state.deferredInstall=null;$("install-btn").hidden=true;}else toast("Use your browser menu and choose Install app or Add to Home Screen.");});
}
function restoreCached(){
  try{const cached=JSON.parse(localStorage.getItem("weatherwise-last"));if(cached?.data){state.data=cached.data;state.selectedHour=currentHourIndex(cached.data);renderAll();const age=Math.round((Date.now()-cached.savedAt)/60000);setStatus(`Showing saved weather data from ${age} minutes ago. Connect to refresh live conditions.`);$("updated-label").textContent="Saved data · may be stale";}}
  catch{localStorage.removeItem("weatherwise-last");}
}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();state.deferredInstall=e;$("install-btn").hidden=false;});
window.addEventListener("appinstalled",()=>toast("WeatherWise installed successfully."));
window.addEventListener("online",()=>{if(state.lastQuery)fetchWeather(state.lastQuery).catch(()=>{});});
document.addEventListener("DOMContentLoaded",()=>{
  bindEvents();initMap();restoreCached();
  if(!state.data)fetchWeather("Hyderabad").catch(()=>setStatus("Add your WeatherAPI key in .env, then refresh this page.",true));
  if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(err=>console.warn("Service worker registration failed",err));
});
