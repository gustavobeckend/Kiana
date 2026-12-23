#!/usr/bin/env bash
# Offline generation of portrait WebP variants. Requires ImageMagick and FFmpeg.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p assets/profile-backgrounds/{portrait,portrait-still}
for source in "$@"; do
  name=$(basename "$source" .webp)
  read -r w h count duration < <(magick identify -ping -format '%W %H %T\n' "$source" | awk 'NR==1{w=$1;h=$2}{n++;d+=$3}END{print w,h,n,d}')
  [ "$duration" -gt 0 ] || duration=$((count*10))
  fps="$((count*100))/$duration"
  height=$(( (h*480/w+1)/2*2 ))
  feather=$((height/6))
  tmp=$(mktemp -d)
  magick -size "480x$feather" gradient:black-white -size "480x$((height-feather*2))" xc:white -size "480x$feather" gradient:white-black -append "$tmp/mask.png"
  magick -limit thread 2 "$source" -coalesce -depth 8 rgb:- | ffmpeg -v error -y -threads 2 -filter_complex_threads 2 -f rawvideo -pixel_format rgb24 -video_size "${w}x${h}" -framerate "$fps" -i pipe:0 -loop 1 -framerate "$fps" -i "$tmp/mask.png" -filter_complex "[0:v]split[base][front];[base]scale=480:600:force_original_aspect_ratio=increase,crop=480:600,gblur=sigma=24,eq=brightness=-0.065[back];[front]scale=480:$height,format=rgb24[fg];[1:v]format=gray[mask];[fg][mask]alphamerge[sharp];[back][sharp]overlay=(W-w)/2:(H-h)/2:shortest=1,format=yuv420p" -frames:v "$count" -an -c:v libwebp_anim -quality 85 -compression_level 2 -loop 0 "assets/profile-backgrounds/portrait/$name.webp"
  frames=$(magick identify -ping -format '%T\n' "assets/profile-backgrounds/portrait/$name.webp" | wc -l)
  index=$((frames*45/100))
  case "$name" in voz|caos|alianca|inseparavel|admirada) index=$((frames*62/100));; esac
  del=""; [ "$index" -eq 0 ] || del="0-$((index-1))"; [ "$index" -eq $((frames-1)) ] || del="${del:+$del,}$((index+1))--1"
  magick -limit thread 2 "assets/profile-backgrounds/portrait/$name.webp" -coalesce ${del:+-delete "$del"} -quality 88 "assets/profile-backgrounds/portrait-still/$name.jpg"
  rm -rf "$tmp"
  echo "$name"
done
