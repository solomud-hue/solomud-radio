package md.solomud.radio;

import android.content.Context;
import android.os.Bundle;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.session.LibraryResult;
import androidx.media3.session.MediaLibraryService.LibraryParams;
import androidx.media3.session.MediaLibraryService.MediaLibrarySession;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSession.ControllerInfo;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

class CarCatalog implements MediaLibrarySession.Callback {
    private final Map<String, MediaItem> items = new HashMap<>();
    private final Map<String, List<MediaItem>> children = new HashMap<>();
    private final String packageName;

    CarCatalog(Context context) {
        packageName = context.getPackageName();
        folder("root", "Solomud Radio", null);
        folder("Moldova", "Молдова", "root");
        folder("Romania", "Румыния", "root");
        folder("Russia", "Россия", "root");
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                context.getAssets().open("car-stations.json"), StandardCharsets.UTF_8))) {
            JSONArray rows = new JSONArray(reader.readLine());
            Map<String, Integer> counts = new HashMap<>();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i);
                String country = row.getString("country");
                if (!children.containsKey(country)) continue;
                int index = counts.containsKey(country) ? counts.get(country) : 0;
                counts.put(country, index + 1);
                String group = country + "/" + index / 40;
                if (index % 40 == 0) folder(group, row.getString("name") + " …", country);
                Bundle extras = new Bundle();
                extras.putString("station", row.toString());
                MediaItem station = new MediaItem.Builder().setMediaId("car/" + row.getString("stationuuid"))
                        .setUri(row.getString("url")).setMediaMetadata(new MediaMetadata.Builder()
                                .setTitle(row.getString("name")).setArtist("Solomud Radio")
                                .setIsBrowsable(false).setIsPlayable(true).setExtras(extras).build()).build();
                items.put(station.mediaId, station);
                children.get(group).add(station);
            }
        } catch (Exception error) {
            android.util.Log.e("SolomudPlayback", "Cannot load car catalog", error);
        }
    }

    private void folder(String id, String title, String parent) {
        MediaItem item = new MediaItem.Builder().setMediaId(id).setMediaMetadata(new MediaMetadata.Builder()
                .setTitle(title).setIsBrowsable(true).setIsPlayable(false).build()).build();
        items.put(id, item);
        children.put(id, new ArrayList<>());
        if (parent != null) children.get(parent).add(item);
    }

    @Override public ListenableFuture<LibraryResult<MediaItem>> onGetLibraryRoot(
            MediaLibrarySession session, ControllerInfo browser, LibraryParams params) {
        return Futures.immediateFuture(LibraryResult.ofItem(items.get("root"), params));
    }

    @Override public ListenableFuture<LibraryResult<MediaItem>> onGetItem(
            MediaLibrarySession session, ControllerInfo browser, String id) {
        MediaItem item = items.get(id);
        return Futures.immediateFuture(item == null ? LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE)
                : LibraryResult.ofItem(item, null));
    }

    @Override public ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> onGetChildren(
            MediaLibrarySession session, ControllerInfo browser, String id, int page, int size, LibraryParams params) {
        List<MediaItem> list = children.get(id);
        if (list == null || page < 0 || size <= 0)
            return Futures.immediateFuture(LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE));
        int start = (int)Math.min(list.size(), (long)page * size);
        int end = (int)Math.min(list.size(), (long)start + size);
        return Futures.immediateFuture(LibraryResult.ofItemList(list.subList(start, end), params));
    }

    @Override public ListenableFuture<List<MediaItem>> onAddMediaItems(
            MediaSession session, ControllerInfo controller, List<MediaItem> requested) {
        if (packageName.equals(controller.getPackageName()))
            return MediaLibrarySession.Callback.super.onAddMediaItems(session, controller, requested);
        List<MediaItem> playable = new ArrayList<>();
        for (MediaItem request : requested) {
            MediaItem item = items.get(request.mediaId);
            if (item == null || item.localConfiguration == null)
                return Futures.immediateFailedFuture(new IllegalArgumentException("Unknown station"));
            playable.add(item);
        }
        return Futures.immediateFuture(playable);
    }
}
