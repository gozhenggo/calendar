(function () {
  "use strict";

  var TZ = "Asia/Shanghai";
  var WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
  var STATUS_TONE = {
    "待开奖": "pending",
    "已中奖": "won",
    "未中奖": "neutral",
    "已跳过": "neutral",
    "已失效": "warning"
  };

  var state = {
    filter: "all",
    year: null,
    month: null,
    selectedDate: null
  };

  function pad2(value) {
    var s = String(value);
    return s.length === 1 ? "0" + s : s;
  }

  function beijingNow() {
    var parts = {};
    var formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());
    for (var i = 0; i < formatted.length; i++) {
      if (formatted[i].type !== "literal") {
        parts[formatted[i].type] = formatted[i].value;
      }
    }
    return {
      date: parts.year + "-" + parts.month + "-" + parts.day,
      time: pad2(parts.hour) + ":" + pad2(parts.minute),
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day)
    };
  }

  function formatBeijingDate(dateStr, timeStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!m) return dateStr;
    var text = m[1] + "年" + Number(m[2]) + "月" + Number(m[3]) + "日";
    if (timeStr) text += " " + timeStr;
    return text;
  }

  function parseDrawAt(drawAt) {
    if (!drawAt) return null;
    var match = /^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s+(\d{1,2}):(\d{2}))?/.exec(drawAt);
    if (!match) return null;
    var time = match[4] != null ? pad2(match[4]) + ":" + match[5] : null;
    return {
      date: match[1] + "-" + pad2(match[2]) + "-" + pad2(match[3]),
      time: time
    };
  }

  function isOverdue(item, now) {
    if (item.group !== "pending") return false;
    var parsed = parseDrawAt(item.drawAt);
    if (!parsed) return false;
    if (parsed.date < now.date) return true;
    if (parsed.date > now.date) return false;
    if (parsed.time === null) return false;
    return parsed.time <= now.time;
  }

  function isTodayUpcoming(item, now) {
    if (item.group !== "pending") return false;
    var parsed = parseDrawAt(item.drawAt);
    if (!parsed || parsed.date !== now.date) return false;
    if (parsed.time === null) return true;
    return parsed.time > now.time;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    try {
      var parsed = new URL(url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.href;
      }
    } catch (e) {}
    return null;
  }

  function statusPill(status) {
    var tone = STATUS_TONE[status] || "neutral";
    return '<span class="pill ' + tone + '">' + escapeHtml(status) + "</span>";
  }

  function linkHtml(url) {
    var href = safeUrl(url);
    if (!href) return escapeHtml(url || "");
    return (
      '<a class="link" href="' +
      escapeHtml(href) +
      '" target="_blank" rel="noopener noreferrer">打开原帖</a>'
    );
  }

  function tableAndCards(items, tableId) {
    if (!items.length) return "";
    var rows = items
      .map(function (item) {
        return (
          "<tr>" +
          "<td>" + statusPill(item.status) + "</td>" +
          "<td>" + escapeHtml(item.host) + "</td>" +
          '<td class="prize">' + escapeHtml(item.prize) + "</td>" +
          "<td>" + escapeHtml(item.drawAt) + "</td>" +
          "<td>" + linkHtml(item.link) + "</td>" +
          "</tr>"
        );
      })
      .join("");
    var cards = items
      .map(function (item) {
        return (
          '<article class="card">' +
          '<div class="card-top">' +
          statusPill(item.status) +
          '<span class="when">' + escapeHtml(item.drawAt) + "</span>" +
          "</div>" +
          '<div class="host">' + escapeHtml(item.host) + "</div>" +
          '<p class="prize">' + escapeHtml(item.prize) + "</p>" +
          linkHtml(item.link) +
          "</article>"
        );
      })
      .join("");
    return (
      '<div class="table-wrap">' +
      '<table class="data responsive"' +
      (tableId ? ' id="' + tableId + '"' : "") +
      ">" +
      "<thead><tr><th>状态</th><th>发起人</th><th>奖品</th><th>开奖时间</th><th>动态</th></tr></thead>" +
      "<tbody>" + rows + "</tbody></table></div>" +
      '<div class="cards responsive">' + cards + "</div>"
    );
  }

  function daysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function mondayIndex(year, month, day) {
    var js = new Date(year, month - 1, day).getDay();
    return (js + 6) % 7;
  }

  function monthKey(year, month) {
    return year + "-" + pad2(month);
  }

  function shortEventLabel(item, parsed) {
    var time = parsed.time ? parsed.time : "全天";
    return time + " " + item.host;
  }

  function defaultMonth(now, pending) {
    var currentKey = monthKey(now.year, now.month);
    var months = {};
    for (var i = 0; i < pending.length; i++) {
      var parsed = parseDrawAt(pending[i].drawAt);
      if (parsed) months[parsed.date.slice(0, 7)] = true;
    }
    if (months[currentKey]) {
      return { year: now.year, month: now.month };
    }
    var keys = Object.keys(months).sort();
    if (!keys.length) return { year: now.year, month: now.month };
    var future = keys.filter(function (key) {
      return key >= currentKey;
    });
    var chosen = future.length ? future[0] : keys[keys.length - 1];
    var parts = chosen.split("-");
    return { year: Number(parts[0]), month: Number(parts[1]) };
  }

  function defaultSelectedDate(now, pending) {
    var todayHas = pending.some(function (item) {
      var parsed = parseDrawAt(item.drawAt);
      return parsed && parsed.date === now.date;
    });
    if (todayHas) return now.date;
    var dates = pending
      .map(function (item) {
        var parsed = parseDrawAt(item.drawAt);
        return parsed ? parsed.date : null;
      })
      .filter(Boolean)
      .sort();
    var future = dates.filter(function (date) {
      return date >= now.date;
    });
    return (future[0] || dates[dates.length - 1] || now.date);
  }

  function renderCalendar(pending, now) {
    var year = state.year;
    var month = state.month;
    var firstWeekday = mondayIndex(year, month, 1);
    var totalDays = daysInMonth(year, month);
    var leading = firstWeekday;
    var cells = [];
    var prevMonth = month === 1 ? 12 : month - 1;
    var prevYear = month === 1 ? year - 1 : year;
    var prevDays = daysInMonth(prevYear, prevMonth);
    var i;

    for (i = leading - 1; i >= 0; i--) {
      cells.push({
        year: prevYear,
        month: prevMonth,
        day: prevDays - i,
        outside: true
      });
    }
    for (i = 1; i <= totalDays; i++) {
      cells.push({ year: year, month: month, day: i, outside: false });
    }
    var nextMonth = month === 12 ? 1 : month + 1;
    var nextYear = month === 12 ? year + 1 : year;
    var nextDay = 1;
    while (cells.length % 7 !== 0) {
      cells.push({ year: nextYear, month: nextMonth, day: nextDay, outside: true });
      nextDay += 1;
    }

    var byDate = {};
    pending.forEach(function (item) {
      var parsed = parseDrawAt(item.drawAt);
      if (!parsed) return;
      if (!byDate[parsed.date]) byDate[parsed.date] = [];
      byDate[parsed.date].push({ item: item, parsed: parsed });
    });
    Object.keys(byDate).forEach(function (date) {
      byDate[date].sort(function (a, b) {
        var ta = a.parsed.time || "99:99";
        var tb = b.parsed.time || "99:99";
        if (ta !== tb) return ta < tb ? -1 : 1;
        return a.item.host.localeCompare(b.item.host, "zh-Hans");
      });
    });

    var weekdayHtml = WEEKDAYS.map(function (label) {
      return "<span>" + label + "</span>";
    }).join("");

    var daysHtml = cells
      .map(function (cell) {
        var date = cell.year + "-" + pad2(cell.month) + "-" + pad2(cell.day);
        var events = byDate[date] || [];
        var classes = ["day"];
        if (cell.outside) classes.push("outside");
        if (!events.length) classes.push("muted");
        else classes.push("has-events");
        if (date === now.date) classes.push("today");
        if (date === state.selectedDate) classes.push("selected");
        var preview = events
          .slice(0, 3)
          .map(function (entry) {
            return "<li>" + escapeHtml(shortEventLabel(entry.item, entry.parsed)) + "</li>";
          })
          .join("");
        var more =
          events.length > 3
            ? '<div class="day-more">还有 ' + (events.length - 3) + " 项</div>"
            : "";
        var badge = events.length
          ? '<span class="badge">' + events.length + "</span>"
          : "";
        var tag = events.length ? "button" : "div";
        var attrs = events.length
          ? ' type="button" data-date="' + date + '"'
          : "";
        return (
          "<" + tag + ' class="' + classes.join(" ") + '"' + attrs + ">" +
          '<div class="day-num"><span>' + cell.day + "</span>" + badge + "</div>" +
          (events.length ? '<ul class="day-events">' + preview + "</ul>" + more : "") +
          "</" + tag + ">"
        );
      })
      .join("");

    var selectedEvents = (byDate[state.selectedDate] || []).map(function (entry) {
      return entry.item;
    });
    var selectedLabel = state.selectedDate
      ? formatBeijingDate(state.selectedDate)
      : "";
    var panel =
      state.selectedDate && selectedEvents.length
        ? '<div class="day-panel">' +
          "<h3>" +
          escapeHtml(selectedLabel) +
          " · " +
          selectedEvents.length +
          " 场待开奖（北京时间）</h3>" +
          tableAndCards(selectedEvents, "day-table") +
          "</div>"
        : state.selectedDate
          ? '<div class="day-panel"><p class="empty">' +
            escapeHtml(selectedLabel) +
            " 没有待开奖项目。</p></div>"
          : "";

    return (
      '<div class="cal-toolbar">' +
      '<div class="cal-nav">' +
      '<button class="icon-btn" type="button" data-cal="prev">上一月</button>' +
      '<div class="cal-title">' +
      year +
      "年" +
      month +
      "月</div>" +
      '<button class="icon-btn" type="button" data-cal="next">下一月</button>' +
      "</div>" +
      '<button class="icon-btn" type="button" data-cal="today">今天</button>' +
      "</div>" +
      '<div class="weekdays">' +
      weekdayHtml +
      "</div>" +
      '<div class="days">' +
      daysHtml +
      "</div>" +
      panel
    );
  }

  var lastClockStamp = "";

  function render(options) {
    options = options || {};
    var app = document.getElementById("app");
    var previousScroll = options.preserveScroll ? window.scrollY : null;
    var clock = document.getElementById("clock");
    var meta = document.getElementById("meta");
    var lotteries = window.LOTTERIES;
    var snapshot = window.SNAPSHOT || {};

    if (!Array.isArray(lotteries)) {
      app.innerHTML =
        '<p class="empty">没有读到抽奖数据。请确认 <code>data.js</code> 与 <code>index.html</code> 在同一文件夹，并用浏览器直接打开 <code>index.html</code>。</p>';
      return;
    }

    var now = beijingNow();
    lastClockStamp = now.date + " " + now.time;
    if (clock) {
      clock.textContent = "现在是北京时间 " + formatBeijingDate(now.date, now.time);
    }

    var account = snapshot.account || "空调调低";
    var snapText =
      snapshot.date && snapshot.time
        ? formatBeijingDate(snapshot.date, snapshot.time)
        : "";
    var pending = lotteries.filter(function (item) {
      return item.group === "pending";
    });
    var closed = lotteries.filter(function (item) {
      return item.group === "closed";
    });
    var overdue = lotteries.filter(function (item) {
      return isOverdue(item, now);
    });
    var todayUpcoming = lotteries.filter(function (item) {
      return isTodayUpcoming(item, now);
    });

    if (meta) {
      meta.innerHTML =
        "当前账号「" +
        escapeHtml(account) +
        "」。数据截至 " +
        escapeHtml(snapText) +
        "（北京时间）。打开页面后，「待核对结果」和「今日稍后开奖」按当前北京时间划分，状态不会被自动改写。" +
        '<div class="stats">' +
        '<span class="stat">共 <strong>' + lotteries.length + "</strong> 条</span>" +
        '<span class="stat">待开奖 <strong>' + pending.length + "</strong></span>" +
        '<span class="stat">已结束 <strong>' + closed.length + "</strong></span>" +
        "</div>";
    }

    if (state.year == null) {
      var initial = defaultMonth(now, pending);
      state.year = initial.year;
      state.month = initial.month;
      state.selectedDate = defaultSelectedDate(now, pending);
    }

    var visible = lotteries.filter(function (item) {
      return state.filter === "all" || item.group === state.filter;
    });

    var html = "";

    if (overdue.length) {
      html +=
        '<section class="section overdue">' +
        '<div class="section-head"><div>' +
        "<h2>待核对结果</h2>" +
        '<p class="caption">状态仍是「待开奖」，但开奖时间已过。页面不会自动改成未中奖，请点开链接去原帖核对。</p>' +
        "</div></div>" +
        tableAndCards(overdue) +
        "</section>";
    }

    if (todayUpcoming.length) {
      html +=
        '<section class="section">' +
        '<div class="section-head"><div>' +
        "<h2>今日稍后开奖</h2>" +
        '<p class="caption">当天尚未到点的待开奖场次，时间为北京时间。点开链接即可去原帖查看。</p>' +
        "</div></div>" +
        tableAndCards(todayUpcoming) +
        "</section>";
    }

    html +=
      '<section class="section" id="calendar">' +
      '<div class="section-head"><div>' +
      "<h2>待开奖日程</h2>" +
      '<p class="caption">只包含待开奖项目。时间为北京时间。点击有活动的日期可查看当天明细。</p>' +
      "</div></div>" +
      renderCalendar(pending, now) +
      "</section>";

    html +=
      '<section class="section" id="details">' +
      '<div class="section-head"><div>' +
      "<h2>抽奖明细</h2>" +
      '<p class="caption">截至 ' +
      escapeHtml(snapText) +
      "（北京时间），账号「" +
      escapeHtml(account) +
      "」。筛选只改变当前看法，不会修改数据。</p>" +
      "</div>" +
      '<div class="segmented" role="tablist" aria-label="按状态筛选">' +
      '<button type="button" data-filter="all" aria-pressed="' +
      (state.filter === "all") +
      '">全部<span class="count">' +
      lotteries.length +
      "</span></button>" +
      '<button type="button" data-filter="pending" aria-pressed="' +
      (state.filter === "pending") +
      '">待开奖<span class="count">' +
      pending.length +
      "</span></button>" +
      '<button type="button" data-filter="closed" aria-pressed="' +
      (state.filter === "closed") +
      '">已结束<span class="count">' +
      closed.length +
      "</span></button>" +
      "</div></div>" +
      (visible.length
        ? tableAndCards(visible, "details-table")
        : '<p class="empty">没有符合筛选条件的记录。</p>') +
      "</section>";

    app.innerHTML = html;
    if (previousScroll != null) {
      window.scrollTo(0, previousScroll);
    }
  }

  function shiftMonth(delta) {
    var month = state.month + delta;
    var year = state.year;
    if (month < 1) {
      month = 12;
      year -= 1;
    } else if (month > 12) {
      month = 1;
      year += 1;
    }
    state.year = year;
    state.month = month;
  }

  function onClick(event) {
    var filterBtn = event.target.closest("[data-filter]");
    if (filterBtn) {
      state.filter = filterBtn.getAttribute("data-filter");
      render();
      return;
    }
    var calBtn = event.target.closest("[data-cal]");
    if (calBtn) {
      var action = calBtn.getAttribute("data-cal");
      if (action === "prev") shiftMonth(-1);
      if (action === "next") shiftMonth(1);
      if (action === "today") {
        var now = beijingNow();
        state.year = now.year;
        state.month = now.month;
        state.selectedDate = now.date;
      }
      render();
      return;
    }
    var dayBtn = event.target.closest("button[data-date]");
    if (dayBtn) {
      state.selectedDate = dayBtn.getAttribute("data-date");
      var parts = state.selectedDate.split("-");
      state.year = Number(parts[0]);
      state.month = Number(parts[1]);
      render();
    }
  }

  function init() {
    var app = document.getElementById("app");
    if (!app) return;
    app.addEventListener("click", onClick);
    render();
    setInterval(function () {
      var now = beijingNow();
      var stamp = now.date + " " + now.time;
      if (stamp !== lastClockStamp) {
        render({ preserveScroll: true });
      }
    }, 15000);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) render();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
