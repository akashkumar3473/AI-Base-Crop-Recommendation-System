const icarGuide = {
    title: 'ICAR crop advisories',
    url: 'https://icar.gov.in/en/icar-kharif-agro-advisories-farmers-2025-0',
};

const maizeGuide = {
    title: 'University of Minnesota Extension maize disease guide',
    url: 'https://apps.extension.umn.edu/garden/diagnose/plant/vegetable/corn/leavesspotsstreaks.html',
};

export const cropHealthGuidance = {
    riceBlight: {
        title: 'Possible bacterial leaf blight',
        clue: 'Look for yellowing or straw-coloured patches spreading from the leaf tip or edges.',
        next: [
            'Check several nearby rice plants for similar damage along the tips and edges.',
            'Take a whole-plant photo and contact your local Krishi Vigyan Kendra (KVK) if the damage is spreading.',
        ],
        source: icarGuide,
    },
    riceBlast: {
        title: 'Possible rice leaf blast',
        clue: 'Look for elongated spots with pale centres and pointed ends.',
        next: [
            'Check other leaves on the same plant and nearby plants for the same kind of spots.',
            'If symptoms spread or appear near the grain head, show your photos to your local Krishi Vigyan Kendra (KVK).',
        ],
        source: icarGuide,
    },
    riceBrownSpot: {
        title: 'Possible rice brown spot',
        clue: 'Look for round or oval brown spots. Inspect the centre and edges of several spots in good light.',
        next: [
            'Check whether nearby plants show similar spots and take a photo of the whole plant.',
            'Ask your local Krishi Vigyan Kendra (KVK) to confirm the cause if the spots spread or the plants are stunted.',
        ],
        source: icarGuide,
    },
    riceHispa: {
        title: 'Possible rice hispa damage',
        clue: 'Look for narrow white scrape marks on the leaf and small, spiny beetles on the plant.',
        next: [
            'Check both sides of several leaves and take a separate close-up of any beetle you find.',
            'Share the leaf and insect photos with your local Krishi Vigyan Kendra (KVK) for confirmation.',
        ],
        source: icarGuide,
    },
    maizeRust: {
        title: 'Possible common maize rust',
        clue: 'Look for small reddish-brown raised spots on the upper and lower leaf surfaces.',
        next: [
            'Compare both sides of several leaves and take a close-up of the raised spots.',
            'Note how many plants show symptoms. Seek local confirmation if the damage is spreading.',
        ],
        source: maizeGuide,
    },
    maizeBlight: {
        title: 'Possible northern maize leaf blight',
        clue: 'Look for long, grey-green to tan, cigar-shaped patches on the leaf.',
        next: [
            'Photograph several affected leaves and check whether patches are appearing on higher leaves.',
            'Ask your local Krishi Vigyan Kendra (KVK) to confirm spreading damage and advise on next steps.',
        ],
        source: maizeGuide,
    },
    healthy: {
        title: 'No supported disease matched',
        clue: 'This photo did not match the signs this model is trained to flag. Other crop problems may look different or appear elsewhere on the plant.',
        next: [
            'If you can see damage, take a closer photo of that area and a photo of the full plant.',
            'Check other plants and ask your local Krishi Vigyan Kendra (KVK) if symptoms persist or spread.',
        ],
        source: icarGuide,
    },
};

export const maizePestCheck = {
    title: 'Check for fall armyworm',
    clue: 'Ragged holes and pellet-like droppings in the centre of the plant can be clues. Look into the whorl, where the newest leaves are rolled up.',
    next: 'Photograph any caterpillar and the damaged whorl. Ask your local Krishi Vigyan Kendra (KVK) to confirm the pest.',
    source: icarGuide,
};
