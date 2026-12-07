package com.usapp.phonecalendar;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;

/**
 * Noi, gli impegni dal calendario del telefono (founder, 07/12/2026, opzione
 * A). US only reads: READ_CALENDAR, never WRITE_CALENDAR. The web layer asks
 * for the permission after its own sheet («Porta i tuoi impegni in Noi»),
 * lists the calendars so the user picks them, and reads the instances of the
 * next days of the chosen ones. Only the event id, the title, start, end,
 * all day and the calendar id leave this class: never place, attendees,
 * notes or the organizer. At most MAX_EVENTS, a span of at most MAX_SPAN_MS.
 */
@CapacitorPlugin(
    name = "UsPhoneCalendar",
    permissions = { @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }) }
)
public class UsPhoneCalendarPlugin extends Plugin {
    static final int MAX_EVENTS = 500;
    static final long DAY_MS = 24L * 60 * 60 * 1000;
    static final long MAX_SPAN_MS = 62L * DAY_MS;

    /** "granted", "denied" or "prompt": the web layer decides what to show. */
    private String access() {
        PermissionState state = getPermissionState("calendar");
        if (state == PermissionState.GRANTED) return "granted";
        if (state == PermissionState.DENIED) return "denied";
        return "prompt";
    }

    static String hexColor(int color) {
        return String.format(Locale.ROOT, "#%06x", color & 0xFFFFFF);
    }

    /** A whole-day instance is stored in UTC midnights, its end excluded. */
    static String utcDate(long millis) {
        return Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate().toString();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("access", access()));
    }

    @PluginMethod
    public void requestAccess(PluginCall call) {
        if (getPermissionState("calendar") == PermissionState.GRANTED) {
            call.resolve(new JSObject().put("access", "granted"));
            return;
        }
        requestPermissionForAlias("calendar", call, "accessAnswered");
    }

    @PermissionCallback
    private void accessAnswered(PluginCall call) {
        call.resolve(new JSObject().put("access", access()));
    }

    @PluginMethod
    public void listCalendars(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("Calendar access not granted", "not_granted");
            return;
        }
        String[] projection = {
            CalendarContract.Calendars._ID,
            CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
            CalendarContract.Calendars.ACCOUNT_NAME,
            CalendarContract.Calendars.ACCOUNT_TYPE,
            CalendarContract.Calendars.CALENDAR_COLOR,
            CalendarContract.Calendars.IS_PRIMARY
        };
        JSArray calendars = new JSArray();
        ContentResolver resolver = getContext().getContentResolver();
        try (Cursor cursor = resolver.query(CalendarContract.Calendars.CONTENT_URI, projection,
                CalendarContract.Calendars.VISIBLE + " = 1", null,
                CalendarContract.Calendars.ACCOUNT_NAME + " ASC, " + CalendarContract.Calendars.CALENDAR_DISPLAY_NAME + " ASC")) {
            while (cursor != null && cursor.moveToNext()) {
                JSObject calendar = new JSObject();
                calendar.put("id", String.valueOf(cursor.getLong(0)));
                calendar.put("name", cursor.isNull(1) ? "" : cursor.getString(1));
                calendar.put("accountName", cursor.isNull(2) ? "" : cursor.getString(2));
                calendar.put("accountType", cursor.isNull(3) ? "" : cursor.getString(3));
                calendar.put("color", cursor.isNull(4) ? "" : hexColor(cursor.getInt(4)));
                calendar.put("primary", !cursor.isNull(5) && cursor.getInt(5) == 1);
                calendars.put(calendar);
            }
        } catch (Exception error) {
            call.reject("Calendars not readable", error);
            return;
        }
        call.resolve(new JSObject().put("calendars", calendars));
    }

    @PluginMethod
    public void events(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("Calendar access not granted", "not_granted");
            return;
        }
        Double fromValue = call.getDouble("from");
        Double toValue = call.getDouble("to");
        JSArray ids = call.getArray("calendarIds", new JSArray());
        if (fromValue == null || toValue == null) {
            call.reject("from and to are required", "invalid_range");
            return;
        }
        long from = fromValue.longValue();
        long to = toValue.longValue();
        if (to <= from || to - from > MAX_SPAN_MS) {
            call.reject("Range too long", "invalid_range");
            return;
        }
        List<String> calendarIds = new ArrayList<>();
        try {
            JSONArray list = ids;
            for (int i = 0; i < list.length() && calendarIds.size() < 100; i++) {
                // Only numeric ids, as listCalendars gives them.
                calendarIds.add(String.valueOf(Long.parseLong(list.getString(i))));
            }
        } catch (Exception error) {
            call.reject("Invalid calendar ids", "invalid_calendars");
            return;
        }
        JSArray events = new JSArray();
        if (calendarIds.isEmpty()) {
            call.resolve(new JSObject().put("events", events));
            return;
        }
        StringBuilder placeholders = new StringBuilder();
        for (int i = 0; i < calendarIds.size(); i++) placeholders.append(i == 0 ? "?" : ",?");
        String selection = CalendarContract.Instances.CALENDAR_ID + " IN (" + placeholders + ") AND ("
            + CalendarContract.Instances.STATUS + " IS NULL OR "
            + CalendarContract.Instances.STATUS + " != " + CalendarContract.Events.STATUS_CANCELED + ")";
        String[] projection = {
            CalendarContract.Instances.EVENT_ID,
            CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY,
            CalendarContract.Instances.TITLE,
            CalendarContract.Instances.CALENDAR_ID
        };
        Uri.Builder builder = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(builder, from);
        ContentUris.appendId(builder, to);
        try (Cursor cursor = getContext().getContentResolver().query(builder.build(), projection, selection,
                calendarIds.toArray(new String[0]), CalendarContract.Instances.BEGIN + " ASC")) {
            while (cursor != null && cursor.moveToNext() && events.length() < MAX_EVENTS) {
                long eventId = cursor.getLong(0);
                long begin = cursor.getLong(1);
                long end = cursor.isNull(2) ? begin : Math.max(begin, cursor.getLong(2));
                boolean allDay = !cursor.isNull(3) && cursor.getInt(3) == 1;
                JSObject event = new JSObject();
                // A repeating event has one id for every time: the start tells them apart.
                event.put("id", eventId + ":" + begin);
                event.put("calendarId", String.valueOf(cursor.getLong(5)));
                event.put("title", cursor.isNull(4) ? "" : cursor.getString(4));
                event.put("allDay", allDay);
                if (allDay) {
                    event.put("startDate", utcDate(begin));
                    event.put("endDate", utcDate(Math.max(begin, end - 1)));
                } else {
                    event.put("start", begin);
                    event.put("end", end);
                }
                events.put(event);
            }
        } catch (Exception error) {
            call.reject("Events not readable", error);
            return;
        }
        call.resolve(new JSObject().put("events", events));
    }

    /** Opens one of the user's own commitments in the phone's calendar app. */
    @PluginMethod
    public void openEvent(PluginCall call) {
        String id = call.getString("id", "");
        try {
            String[] parts = id.split(":");
            long eventId = Long.parseLong(parts[0]);
            Intent intent = new Intent(Intent.ACTION_VIEW, ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, eventId));
            if (parts.length > 1) intent.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, Long.parseLong(parts[1]));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception error) {
            call.resolve(new JSObject().put("opened", false));
        }
    }
}
