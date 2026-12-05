package com.housematez.app;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Reads the text of a receipt (photo, screenshot or PDF) on the phone with Google's on-device text recognition.
 * Nothing is uploaded. Lines are grouped into rows by height, and the cells of a row are joined with tabs, which is
 * what web/receipt_parse.js expects. The text is never logged.
 */
final class ReceiptScanner {
    interface Done { void onResult(String text, String error); }

    private static final int MAX_PAGES = 4;

    static void scan(ContentResolver cr, Uri uri, Done done) {
        new Thread(() -> {
            try {
                List<Bitmap> pages = load(cr, uri);
                if (pages.isEmpty()) { done.onResult("", "Could not open that file."); return; }
                TextRecognizer rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                StringBuilder out = new StringBuilder();
                for (Bitmap bmp : pages) {
                    Text t = com.google.android.gms.tasks.Tasks.await(rec.process(InputImage.fromBitmap(bmp, 0)));
                    out.append(rows(t)).append('\n');
                    bmp.recycle();
                }
                rec.close();
                done.onResult(out.toString(), "");
            } catch (Throwable e) {
                done.onResult("", "Could not read that receipt. Try a clearer photo, or paste the text instead.");
            }
        }, "receipt-ocr").start();
    }

    private static List<Bitmap> load(ContentResolver cr, Uri uri) throws Exception {
        List<Bitmap> list = new ArrayList<>();
        String type = cr.getType(uri);
        if (type != null && type.contains("pdf")) {
            try (ParcelFileDescriptor fd = cr.openFileDescriptor(uri, "r"); PdfRenderer pr = new PdfRenderer(fd)) {
                for (int i = 0; i < Math.min(pr.getPageCount(), MAX_PAGES); i++) {
                    try (PdfRenderer.Page p = pr.openPage(i)) {
                        float scale = 2.5f;
                        Bitmap b = Bitmap.createBitmap((int) (p.getWidth() * scale), (int) (p.getHeight() * scale), Bitmap.Config.ARGB_8888);
                        b.eraseColor(0xFFFFFFFF);
                        p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                        list.add(b);
                    }
                }
            }
            return list;
        }
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = cr.openInputStream(uri)) { BitmapFactory.decodeStream(in, null, o); }
        int sample = 1;
        while (o.outWidth / sample > 3000 || o.outHeight / sample > 6000) sample *= 2;   // keep memory sane on long screenshots
        o = new BitmapFactory.Options();
        o.inSampleSize = sample;
        try (InputStream in = cr.openInputStream(uri)) {
            Bitmap b = BitmapFactory.decodeStream(in, null, o);
            if (b != null) list.add(b);
        }
        return list;
    }

    /** Group recognised lines into visual rows (same height), left to right, cells joined by tabs. */
    private static String rows(Text t) {
        List<Text.Line> lines = new ArrayList<>();
        for (Text.TextBlock b : t.getTextBlocks()) lines.addAll(b.getLines());
        Collections.sort(lines, (a, b) -> Integer.compare(cy(a), cy(b)));
        List<List<Text.Line>> rows = new ArrayList<>();
        int rowY = Integer.MIN_VALUE, rowH = 0;
        for (Text.Line l : lines) {
            Rect r = l.getBoundingBox();
            if (r == null) continue;
            if (!rows.isEmpty() && Math.abs(cy(l) - rowY) <= Math.max(rowH, r.height()) * 0.6) {
                rows.get(rows.size() - 1).add(l);
            } else {
                List<Text.Line> row = new ArrayList<>();
                row.add(l);
                rows.add(row);
                rowY = cy(l);
                rowH = r.height();
            }
        }
        StringBuilder sb = new StringBuilder();
        for (List<Text.Line> row : rows) {
            Collections.sort(row, (a, b) -> Integer.compare(a.getBoundingBox().left, b.getBoundingBox().left));
            for (int i = 0; i < row.size(); i++) { if (i > 0) sb.append('\t'); sb.append(row.get(i).getText().replace('\t', ' ')); }
            sb.append('\n');
        }
        return sb.toString();
    }

    private static int cy(Text.Line l) { Rect r = l.getBoundingBox(); return r == null ? 0 : (r.top + r.bottom) / 2; }
}
