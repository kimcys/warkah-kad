-- What a card is for. One design, three products (chosen with the design):
--   digital  the wedding card website (Asas / Premium package), published at <card domain>/<slug>/
--   pdf      the print-ready PDF only (A5 or A6): the customer fills in the names and the event, pays, and downloads the file
--   print    printed cards posted to the customer: the same details, then the size, the quantity and where to send them
ALTER TABLE cards ADD COLUMN product TEXT NOT NULL DEFAULT 'digital' CHECK (product IN ('digital', 'pdf', 'print'));
