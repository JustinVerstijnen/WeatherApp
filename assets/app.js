(function () {
  const location = {
    latitude: 52.68,
    longitude: 5.95,
    timezone: "Europe/Amsterdam",
  };

  const weatherLabels = {
    0: "Helder",
    1: "Licht bewolkt",
    2: "Half bewolkt",
    3: "Bewolkt",
    45: "Mist",
    48: "Rijpmist",
    51: "Lichte motregen",
    53: "Motregen",
    55: "Stevige motregen",
    61: "Lichte regen",
    63: "Regen",
    65: "Zware regen",
    71: "Lichte sneeuw",
    73: "Sneeuw",
    75: "Zware sneeuw",
    80: "Lichte bui",
    81: "Bui",
    82: "Felle bui",
    95: "Onweer",
    96: "Onweer met hagel",
    99: "Zwaar onweer",
  };

  const days = ["Zondag", "Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag"];

  const element = (id) => document.getElementById(id);
  const formatNumber = (value, digits) =>
    value === undefined || Number.isNaN(value)
      ? "-"
      : new Intl.NumberFormat("nl-NL", {
          maximumFractionDigits: digits,
          minimumFractionDigits: digits,
        }).format(value);

  function buildWeatherUrl() {
    const params = new URLSearchParams({
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      timezone: location.timezone,
      past_minutely_15: "8",
      forecast_minutely_15: "8",
      past_hours: "48",
      forecast_days: "4",
      current:
        "temperature_2m,dew_point_2m,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m",
      minutely_15: "precipitation",
      hourly:
        "temperature_2m,dew_point_2m,precipitation,pressure_msl,wind_speed_10m,wind_direction_10m,weather_code",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,dew_point_2m_mean,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant",
    });

    return "https://api.open-meteo.com/v1/forecast?" + params.toString();
  }

  function parseTime(value) {
    return new Date(value).getTime();
  }

  function addMinutes(value, minutes) {
    const date = new Date(value);
    date.setMinutes(date.getMinutes() + minutes);
    const pad = (part) => String(part).padStart(2, "0");
    return (
      date.getFullYear() +
      "-" +
      pad(date.getMonth() + 1) +
      "-" +
      pad(date.getDate()) +
      "T" +
      pad(date.getHours()) +
      ":" +
      pad(date.getMinutes())
    );
  }

  function timeLabel(value) {
    return value.slice(11, 16);
  }

  function dayLabel(value) {
    const date = new Date(value + "T12:00:00");
    return days[date.getDay()];
  }

  function roundTenth(value) {
    const rounded = Math.round(value / 10) * 10;
    return rounded === 360 ? 0 : rounded;
  }

  function windCompass(degrees) {
    return ["N", "NO", "O", "ZO", "Z", "ZW", "W", "NW"][Math.round(degrees / 45) % 8];
  }

  function knotsFromKmh(kmh) {
    return kmh / 1.852;
  }

  function beaufortFromKmh(kmh) {
    const knots = knotsFromKmh(kmh);
    const limits = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64];
    const index = limits.findIndex((limit) => knots < limit);
    return index === -1 ? 12 : index;
  }

  function rainIntensity(value) {
    if (value >= 2.5) return "Zwaar";
    if (value >= 1) return "Matig";
    if (value > 0) return "Licht";
    return "Droog";
  }

  function weatherClass(code) {
    if (code === 0) return "sunny";
    if ([1, 2].includes(code)) return "partly";
    if ([45, 48].includes(code)) return "fog";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
    if (code >= 95) return "storm";
    if (code >= 51) return "rain";
    return "cloudy";
  }

  function buildFiveMinuteRainPoints(series) {
    return (series.time || []).flatMap((time, index) => {
      const amountPerFiveMinutes = ((series.precipitation || [])[index] || 0) / 3;
      return [0, 5, 10].map((offset) => {
        const pointTime = addMinutes(time, offset);
        return {
          time: pointTime,
          label: timeLabel(pointTime),
          amount: amountPerFiveMinutes,
          intensity: amountPerFiveMinutes * 12,
        };
      });
    });
  }

  function sumBetween(points, start, end) {
    return points
      .filter((point) => {
        const time = parseTime(point.time);
        return time > start && time <= end;
      })
      .reduce((total, point) => total + point.amount, 0);
  }

  function setWeatherIcon(target, code, label) {
    target.className = "weather-icon " + weatherClass(code);
    target.setAttribute("aria-label", label);
  }

  function renderRainChart(points, currentTime) {
    const target = element("rain-chart");
    const chartWidth = 720;
    const chartHeight = 190;
    const padding = { top: 18, right: 28, bottom: 30, left: 72 };
    const plotWidth = chartWidth - padding.left - padding.right;
    const plotHeight = chartHeight - padding.top - padding.bottom;
    const maxRain = Math.max(1.8, ...points.map((point) => point.intensity));
    const currentIndex = points.findIndex((point) => point.time === currentTime);
    let activeIndex = Math.max(currentIndex, 0);

    const xForIndex = (index) => padding.left + (index / Math.max(points.length - 1, 1)) * plotWidth;
    const yForIntensity = (intensity) => padding.top + plotHeight - (intensity / maxRain) * plotHeight;
    const nowX = currentIndex >= 0 ? xForIndex(currentIndex) : padding.left + plotWidth / 2;
    const path = points
      .map((point, index) => {
        const x = xForIndex(index);
        const y = yForIntensity(point.intensity);
        return (index === 0 ? "M" : "L") + " " + x.toFixed(2) + " " + y.toFixed(2);
      })
      .join(" ");
    const areaPath =
      path + " L " + (padding.left + plotWidth) + " " + (padding.top + plotHeight) + " L " + padding.left + " " + (padding.top + plotHeight) + " Z";

    target.innerHTML = `
      <svg viewBox="0 0 ${chartWidth} ${chartHeight}" role="img">
        <title>Neerslag rond nu in Vollenhove</title>
        <desc>De grafiek toont neerslag per vijf minuten.</desc>
        ${[0.25, 1, 2.5]
          .map((level) => {
            const y = padding.top + plotHeight - (level / maxRain) * plotHeight;
            return `<line x1="${padding.left}" x2="${padding.left + plotWidth}" y1="${y}" y2="${y}"></line>`;
          })
          .join("")}
        <text x="12" y="${padding.top + plotHeight - (2.5 / maxRain) * plotHeight + 4}">Zwaar</text>
        <text x="12" y="${padding.top + plotHeight - (1 / maxRain) * plotHeight + 4}">Matig</text>
        <text x="12" y="${padding.top + plotHeight - (0.25 / maxRain) * plotHeight + 4}">Licht</text>
        <path class="rain-area" d="${areaPath}"></path>
        <path class="rain-line" d="${path}"></path>
        <line class="now-line" x1="${nowX}" x2="${nowX}" y1="${padding.top - 8}" y2="${padding.top + plotHeight}"></line>
        <text class="now-label" x="${nowX - 10}" y="14">Nu</text>
        <g class="active-layer"></g>
        ${points
          .filter((_, index) => index === 0 || index === Math.floor(points.length / 2) || index === points.length - 1)
          .map((point) => `<text class="axis-label" x="${xForIndex(points.indexOf(point))}" y="${chartHeight - 6}">${timeLabel(point.time)}</text>`)
          .join("")}
      </svg>
    `;

    const svg = target.querySelector("svg");
    const activeLayer = target.querySelector(".active-layer");

    function drawActive(index) {
      activeIndex = Math.max(0, Math.min(points.length - 1, index));
      const point = points[activeIndex];
      const activeX = xForIndex(activeIndex);
      const activeY = yForIntensity(point.intensity);
      const tooltipX = Math.max(78, Math.min(activeX + 8, chartWidth - 152));
      activeLayer.innerHTML = `
        <line class="hover-line" x1="${activeX}" x2="${activeX}" y1="${padding.top}" y2="${padding.top + plotHeight}"></line>
        <circle class="hover-dot" cx="${activeX}" cy="${activeY}" r="5"></circle>
        <g class="rain-tooltip" transform="translate(${tooltipX} 4)">
          <rect width="144" height="58" rx="8"></rect>
          <text x="72" y="17">${timeLabel(point.time)}</text>
          <text x="72" y="34">${formatNumber(point.amount, 2)} mm / 5 min</text>
          <text x="72" y="50">${formatNumber(point.intensity, 2)} mm/u</text>
        </g>
      `;
    }

    svg.addEventListener("pointermove", (event) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((event.clientX - rect.left) / rect.width) * chartWidth;
      const rawIndex = Math.round(((svgX - padding.left) / plotWidth) * (points.length - 1));
      drawActive(rawIndex);
    });

    svg.addEventListener("pointerleave", () => drawActive(Math.max(currentIndex, 0)));
    drawActive(activeIndex);
  }

  function renderForecast(data, todayIndex) {
    const grid = element("forecast-grid");
    const nextDays = data.daily.time.slice(todayIndex + 1, todayIndex + 4);
    grid.innerHTML = nextDays
      .map((date) => {
        const index = data.daily.time.indexOf(date);
        const code = data.daily.weather_code[index] || 3;
        const wind = data.daily.wind_speed_10m_max[index] || 0;
        const direction = data.daily.wind_direction_10m_dominant[index] || 0;

        return `
          <article class="forecast-card">
            <div>
              <p>${dayLabel(date)}</p>
              <strong>${date.slice(8, 10)}-${date.slice(5, 7)}</strong>
            </div>
            <div class="forecast-icon-box">
              <span class="weather-icon ${weatherClass(code)}" role="img" aria-label="${weatherLabels[code] || "Weerbeeld"}"></span>
            </div>
            <dl>
              <div><dt>Temperatuur</dt><dd>${formatNumber(data.daily.temperature_2m_min[index], 0)}&deg; / ${formatNumber(
                data.daily.temperature_2m_max[index],
                0,
              )}&deg;</dd></div>
              <div><dt>Neerslag</dt><dd>${formatNumber(data.daily.precipitation_sum[index], 1)} mm</dd></div>
              <div><dt>Dauwpunt</dt><dd>${formatNumber(data.daily.dew_point_2m_mean[index], 1)}&deg;C</dd></div>
              <div><dt>Wind</dt><dd>${windCompass(direction)} ${roundTenth(direction)}&deg; - ${formatNumber(wind, 0)} km/u</dd></div>
            </dl>
          </article>
        `;
      })
      .join("");
  }

  function renderWeather(data) {
    const current = data.current;
    const points = buildFiveMinuteRainPoints(data.minutely_15);
    const currentMs = parseTime(current.time);
    const todayIndex = Math.max(0, data.daily.time.findIndex((date) => current.time.startsWith(date)));
    const label = weatherLabels[current.weather_code] || "Weerbeeld";
    const windDegrees = roundTenth(current.wind_direction_10m);
    const windKmh = current.wind_speed_10m;

    element("updated").textContent = "Bijgewerkt om " + timeLabel(current.time) + " lokale tijd";
    element("current-temp").innerHTML = formatNumber(current.temperature_2m, 1) + "&deg;C";
    element("current-label").textContent = label;
    setWeatherIcon(element("current-icon"), current.weather_code, label);
    element("min-max").innerHTML =
      formatNumber(data.daily.temperature_2m_min[todayIndex], 1) + "&deg;C - " + formatNumber(data.daily.temperature_2m_max[todayIndex], 1) + "&deg;C";
    element("dew-point").innerHTML = "Dauwpunt " + formatNumber(current.dew_point_2m, 1) + "&deg;C";
    element("pressure").textContent = formatNumber(current.pressure_msl, 0) + " hPa";
    element("wind-direction").innerHTML = windCompass(current.wind_direction_10m) + " " + windDegrees + "&deg;";
    element("wind-speed").textContent =
      formatNumber(knotsFromKmh(windKmh), 1) + " kts - " + beaufortFromKmh(windKmh) + " bft - " + formatNumber(windKmh, 1) + " km/u";
    element("rain-pill").textContent = rainIntensity(current.precipitation);
    element("rain-last").textContent = formatNumber(sumBetween(points, currentMs - 2 * 60 * 60 * 1000, currentMs), 2) + " mm";
    element("rain-next").textContent = formatNumber(sumBetween(points, currentMs, currentMs + 2 * 60 * 60 * 1000), 2) + " mm";
    element("rain-day").textContent = formatNumber(data.daily.precipitation_sum[todayIndex] || 0, 1) + " mm";
    renderRainChart(points, current.time);
    renderForecast(data, todayIndex);
  }

  async function loadWeather() {
    try {
      const response = await fetch(buildWeatherUrl(), { cache: "no-store" });
      if (!response.ok) throw new Error("Open-Meteo gaf geen succesvolle response.");
      renderWeather(await response.json());
      element("error-panel").classList.add("is-hidden");
    } catch (error) {
      element("error-panel").classList.remove("is-hidden");
      console.error(error);
    }
  }

  loadWeather();
  window.setInterval(loadWeather, 10 * 60 * 1000);
})();
