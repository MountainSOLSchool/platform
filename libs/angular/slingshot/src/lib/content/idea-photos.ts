export interface IdeaPhoto {
    /** Who took it, or who published it. Shown on the idea's page. */
    by: string;
    /** Where the photo, or the clip it was taken from, can be seen. */
    url: string;
}

/**
 * Real photos of the ideas, by id, printed in dots of three colors by
 * `tools/slingshot-topics/print.py`. An idea that isn't here still has a
 * drawing.
 */
export const PHOTOS: Partial<Record<string, IdeaPhoto>> = {
    trout: {
        by: 'Ryan Hagerty, US Fish and Wildlife Service',
        url: 'https://commons.wikimedia.org/wiki/File:Brook_trout_7_February_2022.png',
    },
    hellbender: {
        by: 'US Fish and Wildlife Service',
        url: 'https://commons.wikimedia.org/wiki/File:Eastern_Hellbender_Project_(23387303851).jpg',
    },
    bats: {
        by: 'North American Bat Monitoring Program',
        url: 'https://commons.wikimedia.org/wiki/File:Banded_Little_brown_bat.jpg',
    },
    crayfish: {
        by: 'US Fish and Wildlife Service',
        url: 'https://commons.wikimedia.org/wiki/File:Orconectes_rusticus_(23755522911).jpg',
    },
    firefly: {
        by: 'beewonder',
        url: 'https://commons.wikimedia.org/wiki/File:Photinus_pyralis_179780353.jpg',
    },
    hemlock: {
        by: 'US Forest Service',
        url: 'https://commons.wikimedia.org/wiki/File:Hemlock_woolly_adelgid_identified_by_the_white_woolly_masses_on_branches_(51443736999).jpg',
    },
    crossing: {
        by: 'Bill Michalek',
        url: 'https://commons.wikimedia.org/wiki/File:Ambystoma_maculatum_267053689.jpg',
    },
    lunch: {
        by: 'US Department of Agriculture',
        url: 'https://commons.wikimedia.org/wiki/File:20170920-FNS-LSC-0391_(36963832320).jpg',
    },
    meds: {
        by: 'Valerie Monroy, US Air Force',
        url: 'https://commons.wikimedia.org/wiki/File:DEA_to_host_national_prescription_drug_take-back_160324-F-HC995-002.jpg',
    },
    paper: {
        by: '01x07x2022000',
        url: 'https://commons.wikimedia.org/wiki/File:Poor_paper_recycling.jpg',
    },
    bus: {
        by: 'US Department of the Interior',
        url: 'https://commons.wikimedia.org/wiki/File:Government_operated_Indian_school_school_bus_in_the_United_States.jpg',
    },
    burn: {
        by: 'John Vachon, US National Archives',
        url: 'https://commons.wikimedia.org/wiki/File:BURNING_GARBAGE_AT_AN_OPEN_DUMP_ON_HIGHWAY_112_-_NARA_-_546381.jpg',
    },
    monitor: {
        by: 'US Bureau of Land Management',
        url: 'https://commons.wikimedia.org/wiki/File:Air_quality_monitoring_(48620258841).jpg',
    },
    dogs: {
        by: 'Mountain SOL',
        url: 'https://www.mountainsol.org/',
    },
    spruce: {
        by: 'Mountain SOL',
        url: 'https://www.mountainsol.org/',
    },
    bank: {
        by: 'Mountain SOL',
        url: 'https://www.mountainsol.org/',
    },
    mayfly: {
        by: 'Mountain SOL',
        url: 'https://www.mountainsol.org/',
    },
    bare: {
        by: 'Mountain SOL',
        url: 'https://www.mountainsol.org/',
    },
    lawn: {
        by: 'National Park Service',
        url: 'https://archive.org/details/nps-video-wica-buzzing-bee',
    },
    monarch: {
        by: 'Truem',
        url: 'https://commons.wikimedia.org/wiki/File:Monarch_butterfly_1.webm',
    },
    maple: {
        by: 'National Park Service',
        url: 'https://archive.org/details/nps-video-olym-autumn-leaves-peabody-creek-area',
    },
    solar: {
        by: 'U.S. Department of Agriculture',
        url: 'https://commons.wikimedia.org/wiki/File:20220810-RD-LSC-0330-Timelapse-5_4K.webm',
    },
    flood: {
        by: 'National Park Service',
        url: 'https://archive.org/details/nps-video-yell-minute-out-in-it-flood-event-june-13-2022',
    },
    smoke: {
        by: 'National Park Service',
        url: 'https://archive.org/details/nps-video-redw-a-perfect-day-to-burn',
    },
    salt: {
        by: 'National Park Service',
        url: 'https://archive.org/details/nps-video-brca-snowblower-at-bryce-canyon',
    },
    menu: {
        by: 'JaredMcKenzie',
        url: 'https://commons.wikimedia.org/wiki/File:Cows_feeding_on_hay.webm',
    },
    bog: {
        by: 'National Park Service',
        url: 'https://archive.org/details/nps-video-gwmp-george-washington-memorial-parkway-b-roll-package',
    },
};
