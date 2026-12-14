-- Which family an RSVP guest is from (Pihak Pengantin Lelaki or Perempuan), so the couple can count each side. Optional: cards published before this
-- send RSVPs without it, and those rows stay NULL.
ALTER TABLE rsvps ADD COLUMN side TEXT CHECK (side IS NULL OR side IN ('Lelaki', 'Perempuan'));
