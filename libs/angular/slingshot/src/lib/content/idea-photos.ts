export interface IdeaPhoto {
    /** Who took it, or who published it. Shown on the idea's page. */
    by: string;
    /** Where the photo, or the clip it was taken from, can be seen. */
    url: string;
}

/**
 * Real photos of the ideas, by id, printed in dots of three colors by
 * `tools/slingshot-topics/print.py`. Every idea needs one.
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
    drain: {
        by: 'Eric Vance, US Environmental Protection Agency',
        url: 'https://commons.wikimedia.org/wiki/File:412_DSP_Runoff_067_-_DPLA_-_efd7e162bb2a4a0b52ef6dd4d3498bae.jpg',
    },
    bottle: {
        by: 'Visviva',
        url: 'https://commons.wikimedia.org/wiki/File:Coca-Cola_2_liter_bleaching.jpg',
    },
    classroom: {
        by: 'Orgio89',
        url: 'https://commons.wikimedia.org/wiki/File:20230709_English_classroom_in_school.jpg',
    },
    drafts: {
        by: 'US Air Force',
        url: 'https://commons.wikimedia.org/wiki/File:Caulking,_USAF.jpg',
    },
    bus: {
        by: 'Winnebaggo',
        url: 'https://commons.wikimedia.org/wiki/File:Blue_Bird_All-American_RE_-_Leon_District_Schools,_FL_-_2052N.jpg',
    },
    bags: {
        by: 'Myotus',
        url: 'https://commons.wikimedia.org/wiki/File:Plastic_grocery_shopping_bags_stuck_in_bush_catching_the_wind-Fences_in_background.jpg',
    },
    phones: {
        by: 'WrS.tm.pl',
        url: 'https://commons.wikimedia.org/wiki/File:20250628_191627_MaxCom_36D.jpg',
    },
    shirt: {
        by: 'Seattle City Council',
        url: 'https://commons.wikimedia.org/wiki/File:CM_Juarez_District_5_Tour_-_Mary%27s_Place_(24513339843).jpg',
    },
    microfiber: {
        by: 'Dany kg',
        url: 'https://commons.wikimedia.org/wiki/File:Fagor_washing_machine_front_FF6314.jpg',
    },
    repair: {
        by: 'Camden Cyclists',
        url: 'https://commons.wikimedia.org/wiki/File:KTBW_2017_(32920703270).jpg',
    },
    orange: {
        by: 'Bill Gillette, US National Archives',
        url: 'https://commons.wikimedia.org/wiki/File:ACID_DRAINAGE_FROM_MINE_(FROM_THE_DOCUMERICA-1_EXHIBITION_FOR_OTHER_IMAGES_IN_THIS_ASSIGNMENT,_SEE_FICHE_NUMBERS_20..._-_NARA_-_552994.jpg',
    },
    ramps: {
        by: 'Ɱ, Wikimedia Commons',
        url: 'https://commons.wikimedia.org/wiki/File:RampBunch.png',
    },
};
