/* Streaming animated WebP decoder. Writes one complete RGBA canvas per frame. */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <webp/demux.h>

int main(int argc, char **argv) {
    if (argc != 2) return 2;
    FILE *f = fopen(argv[1], "rb");
    if (!f) return 2;
    if (fseek(f, 0, SEEK_END)) { fclose(f); return 2; }
    long n = ftell(f);
    if (n <= 0 || n > 64L * 1024 * 1024 || fseek(f, 0, SEEK_SET)) {
        fclose(f); return 2;
    }
    uint8_t *bytes = malloc((size_t)n);
    if (!bytes || fread(bytes, 1, (size_t)n, f) != (size_t)n) {
        free(bytes); fclose(f); return 2;
    }
    fclose(f);
    WebPData data = { bytes, (size_t)n };
    WebPAnimDecoderOptions options;
    if (!WebPAnimDecoderOptionsInit(&options)) { free(bytes); return 2; }
    options.color_mode = MODE_RGBA;
    options.use_threads = 1; /* libwebp uses architecture-specific SIMD where available */
    setvbuf(stdout, NULL, _IOFBF, 256 * 1024);
    WebPAnimDecoder *dec = WebPAnimDecoderNew(&data, &options);
    WebPAnimInfo info;
    int rc = 1;
    if (dec && WebPAnimDecoderGetInfo(dec, &info) &&
        info.canvas_width && info.canvas_height &&
        info.canvas_width <= 4096 && info.canvas_height <= 4096) {
        size_t frame_size = (size_t)info.canvas_width * info.canvas_height * 4;
        unsigned count = 0;
        while (WebPAnimDecoderHasMoreFrames(dec)) {
            uint8_t *frame;
            int timestamp;
            if (!WebPAnimDecoderGetNext(dec, &frame, &timestamp) ||
                fwrite(frame, 1, frame_size, stdout) != frame_size) goto done;
            count++;
        }
        if (count == info.frame_count && fflush(stdout) == 0) rc = 0;
    }
done:
    if (dec) WebPAnimDecoderDelete(dec);
    free(bytes);
    return rc;
}
