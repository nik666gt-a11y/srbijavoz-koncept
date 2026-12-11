"""Render a review image for the generated Serbian rail graph (no app dependency)."""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
graph = json.loads((ROOT / "data/graph.json").read_text(encoding="utf-8"))
stations_doc = json.loads((ROOT / "data/stations.json").read_text(encoding="utf-8"))
stations = stations_doc["stations"]
width, height, scale = 960, 1200, 2
image = Image.new("RGB", (width * scale, height * scale), "#F3F0E8")
draw = ImageDraw.Draw(image)

def mercator(lon, lat):
    radius = 6378137
    x = radius * math.radians(lon)
    y = radius * math.log(math.tan(math.pi / 4 + math.radians(max(-85, min(85, lat))) / 2))
    return x, y

all_points = [mercator(lon, lat) for edge in graph["edges"] for lon, lat in edge["lod"]["medium"]]
min_x = min(point[0] for point in all_points)
max_x = max(point[0] for point in all_points)
min_y = min(point[1] for point in all_points)
max_y = max(point[1] for point in all_points)
pad = 72
ratio = min((width - pad * 2) / (max_x - min_x), (height - pad * 2) / (max_y - min_y))
map_width = (max_x - min_x) * ratio
map_height = (max_y - min_y) * ratio
offset_x = (width - map_width) / 2
offset_y = (height - map_height) / 2

def xy(lon, lat):
    x, y = mercator(lon, lat)
    return ((offset_x + (x - min_x) * ratio) * scale, (height - offset_y - (y - min_y) * ratio) * scale)

for edge in graph["edges"]:
    points = [xy(lon, lat) for lon, lat in edge["lod"]["medium"]]
    if len(points) >= 2:
        draw.line(points, fill="#0E2142", width=(4 if edge["major"] else 3) * scale, joint="curve")

for station in stations:
    px, py = xy(station["lng"], station["lat"])
    radius = (4 if station["rank"] <= 2 else 2.5) * scale
    draw.ellipse((px - radius, py - radius, px + radius, py + radius), fill="#FFFFFF", outline="#0E2142", width=scale)

labels = {"Beograd centar", "Novi Sad", "Niš", "Subotica", "Užice", "Kragujevac", "Valjevo"}
try:
    font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 13 * scale)
except OSError:
    font = ImageFont.load_default()
for station in stations:
    if station["name"] not in labels and station.get("nameSrLatn") not in labels:
        continue
    px, py = xy(station["lng"], station["lat"])
    label = station.get("nameSrLatn") or station["name"]
    offset = (-86, 14) if label == "Beograd centar" else (8, -8)
    draw.text((px + offset[0] * scale, py + offset[1] * scale), label, font=font, fill="#0E2142", stroke_width=2 * scale, stroke_fill="#F3F0E8")

small = image.resize((width, height), Image.Resampling.LANCZOS)
small.save(ROOT / "data/map-network-preview.png", optimize=True)
