import { PlayerNationality } from '../types';

export interface CulturalNamePool {
    firstNames: string[];
    lastNames: string[];
}

/**
 * Culturally authentic first-name and surname pools for all 82 PlayerNationality codes.
 * Used for:
 * - Localization of procedurally generated filler squads (createGenericSquad / ensureMinimumSquadDepth)
 * - Youth academy & regen generation
 * - Regionalized coaches, scouts and club staff
 */
export const NATIONALITY_NAME_POOLS: Record<PlayerNationality, CulturalNamePool> = {
    // South America
    ARG: {
        firstNames: ['Mateo', 'Lucas', 'Tomás', 'Bautista', 'Franco', 'Joaquín', 'Valentín', 'Agustín', 'Federico', 'Ignacio', 'Nicolás', 'Facundo', 'Tobías', 'Luciano', 'Rodrigo', 'Maximiliano', 'Santiago', 'Thiago'],
        lastNames: ['Domínguez', 'Pereyra', 'Peralta', 'Ledesma', 'Ferreyra', 'Acosta', 'Quiroga', 'Cabrera', 'Roldán', 'Villalba', 'Sosa', 'Bustamante', 'Maidana', 'Vega', 'Herrera', 'Cáceres', 'Mansilla', 'Vera', 'Pacheco', 'Cardozo'],
    },
    BRA: {
        firstNames: ['Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Bruno', 'Gustavo', 'Pedro', 'Felipe', 'Thiago', 'Leonardo', 'Caio', 'Igor', 'Vinícius', 'Henrique', 'Danilo', 'Murilo', 'Guilherme', 'Eduardo'],
        lastNames: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Lima', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Araújo', 'Ribeiro', 'Carvalho', 'Ferreira', 'Cardoso', 'Gomes', 'Teixeira', 'Moreira', 'Correia', 'Mendes'],
    },
    URU: {
        firstNames: ['Rodrigo', 'Facundo', 'Sebastián', 'Matías', 'Agustín', 'Joaquín', 'Ignacio', 'Maximiliano', 'Santiago', 'Federico', 'Nicolás', 'Diego', 'Emiliano', 'Bruno', 'Lucas'],
        lastNames: ['Rodríguez', 'Olivera', 'Pereira', 'Cabrera', 'Techera', 'Silvera', 'Alonso', 'Báez', 'Méndez', 'Lemos', 'Pintado', 'Coelho', 'Barrios', 'Cardozo', 'Varela', 'Ramos'],
    },
    PAR: {
        firstNames: ['Derlis', 'Ángel', 'Gustavo', 'Blas', 'Fabrizio', 'Junior', 'Néstor', 'Héctor', 'Rodrigo', 'Iván', 'Hugo', 'Matías', 'Jorge', 'Marcos', 'Mathías'],
        lastNames: ['Benítez', 'Giménez', 'Sanabria', 'Cáceres', 'Bogado', 'Enciso', 'Villamayor', 'Gamarra', 'Salinas', 'Ovelar', 'Ávalos', 'Ferreira', 'Bareiro', 'Mendieta', 'Alonso', 'Valdez'],
    },
    CHI: {
        firstNames: ['Matías', 'Felipe', 'Benjamín', 'Esteban', 'Diego', 'Cristóbal', 'Ignacio', 'Sebastián', 'Vicente', 'Gabriel', 'Nicolás', 'Mauricio', 'Bastián', 'Rodrigo', 'Gonzalo'],
        lastNames: ['Fuenzalida', 'Valenzuela', 'Tapia', 'Riquelme', 'Orellana', 'Pavez', 'Contreras', 'Araya', 'Carrasco', 'Cortés', 'Espinoza', 'Sepúlveda', 'Gutiérrez', 'Muñoz', 'Henríquez', 'Rojas'],
    },
    COL: {
        firstNames: ['Juan', 'Andrés', 'Cristian', 'Duván', 'Yerson', 'Jhon', 'Daniel', 'Kevin', 'Santiago', 'Camilo', 'Brayan', 'Deiber', 'Rafael', 'Johan', 'Yeison'],
        lastNames: ['Mosquera', 'Quintero', 'Mina', 'Hinestroza', 'Caicedo', 'Cuadrado', 'Murillo', 'Moreno', 'Arias', 'Rentería', 'Lucumí', 'Palacios', 'Córdoba', 'Salazar', 'Giraldo', 'Llinás'],
    },
    ECU: {
        firstNames: ['Moisés', 'Piero', 'Jhon', 'Jeremy', 'José', 'Gonzalo', 'Kendry', 'Xavier', 'Félix', 'Carlos', 'Ángel', 'Jackson', 'Byron', 'Ayrton', 'Kevin'],
        lastNames: ['Quintero', 'Méndez', 'Arboleda', 'Preciado', 'Cifuentes', 'Porozo', 'Plata', 'Mena', 'Estupiñán', 'Gruezo', 'Ayoví', 'Corozo', 'Reasco', 'Carabalí', 'Hurtado'],
    },
    PER: {
        firstNames: ['Renato', 'Luis', 'Yoshimar', 'Aldo', 'Sergio', 'Piero', 'Gianluca', 'Bryan', 'Jairo', 'Miguel', 'Christofer', 'Jesús', 'Marcos', 'Wilder', 'André'],
        lastNames: ['Tapia', 'Advíncula', 'Callens', 'Corzo', 'Quispe', 'Reyna', 'Flores', 'Carrillo', 'Yotún', 'Zanelatto', 'Grimaldo', 'Sonne', 'Araujo', 'Santamaría', 'Loyola'],
    },
    VEN: {
        firstNames: ['Yangel', 'Telasco', 'Jon', 'Jefferson', 'Nahuel', 'Darwin', 'Cristian', 'Eduard', 'Miguel', 'José', 'Tomás', 'Wilker', 'Eric', 'Kervin', 'Wuilker'],
        lastNames: ['Soteldo', 'Rincón', 'Osorio', 'Ferraresi', 'Navarro', 'Aramburu', 'Segovia', 'Bello', 'Machís', 'Cásseres', 'Martínez', 'Ángel', 'Fariñez', 'Romo', 'Vargas'],
    },
    BOL: {
        firstNames: ['Ramiro', 'Gabriel', 'Roberto', 'Carmelo', 'Boris', 'Diego', 'Miguel', 'Lucas', 'Marcelo', 'José', 'Henry', 'Moisés', 'Erwin', 'Fernando', 'Adalid'],
        lastNames: ['Vaca', 'Villamil', 'Algarañaz', 'Céspedes', 'Sagredo', 'Haquín', 'Justiniano', 'Suárez', 'Medina', 'Chávez', 'Cuéllar', 'Quinteros', 'Bejarano', 'Saavedra', 'Terrazas'],
    },

    // North / Central America & Caribbean
    MEX: {
        firstNames: ['Diego', 'Luis', 'Carlos', 'Alexis', 'Roberto', 'Erik', 'Orbelín', 'César', 'Jesús', 'Sebastián', 'Jorge', 'Gerardo', 'Uriel', 'Marcel', 'Israel'],
        lastNames: ['Romo', 'Montes', 'Vásquez', 'Lainez', 'Alvarado', 'Gutiérrez', 'Chávez', 'Vega', 'Reyes', 'Sánchez', 'Aguirre', 'Arteaga', 'Córdova', 'Ruiz', 'Huerta', 'Lira'],
    },
    USA: {
        firstNames: ['Tyler', 'Weston', 'Brenden', 'Austin', 'Jordan', 'Walker', 'Caleb', 'Nathan', 'Owen', 'Mason', 'Dylan', 'Trevor', 'Cole', 'Grant', 'Connor', 'Miles'],
        lastNames: ['Adams', 'Aaronson', 'Zimmerman', 'Robinson', 'Carter', 'Brooks', 'Bennett', 'Sullivan', 'Miller', 'Foster', 'Callahan', 'Parker', 'Reynolds', 'Hayes', 'Coleman', 'Murphy'],
    },
    CAN: {
        firstNames: ['Liam', 'Cyle', 'Tajon', 'Alphonso', 'Ismaël', 'Stephen', 'Noah', 'Lucas', 'Olivier', 'Tristan', 'Mathieu', 'Jacob', 'Samuel', 'Ethan', 'Owen'],
        lastNames: ['Johnston', 'Eustáquio', 'Buchanan', 'Koné', 'Larin', 'Fraser', 'Bouchard', 'Tremblay', 'Campbell', 'Gagnon', 'MacDonald', 'Lavoie', 'Pelletier', 'Bélanger', 'Mitchell'],
    },
    JAM: {
        firstNames: ['Leon', 'Shamar', 'Bobby', 'Andre', 'Demarai', 'Dexter', 'Joel', 'Kaheim', 'Michail', 'Ethan', 'Damion', 'Kemar', 'Daniel', 'Ravel'],
        lastNames: ['Blake', 'Lowe', 'Nicholson', 'Pinnock', 'Decordova', 'Lembikisa', 'Latibeaudiere', 'Dixon', 'Lawrence', 'Grant', 'Thomas', 'Campbell', 'Gordon', 'Williams'],
    },
    CRC: {
        firstNames: ['Manfred', 'Joel', 'Francisco', 'Kendall', 'Brandon', 'Josimar', 'Warren', 'Patrick', 'Julio', 'Juan', 'Orlando', 'Kenneth', 'Ariel', 'Yeltsin'],
        lastNames: ['Ugalde', 'Calvo', 'Waston', 'Aguilera', 'Alcócer', 'Madrigal', 'Sequeira', 'Vargas', 'Galo', 'Brenes', 'Araya', 'Quesada', 'Mora', 'Salas'],
    },
    PAN: {
        firstNames: ['Adalberto', 'Michael', 'José', 'Édgar', 'Ismael', 'Fidel', 'César', 'Eric', 'Orlando', 'Camilo', 'Eduardo', 'Roderick', 'Abdiel', 'Cristian'],
        lastNames: ['Carrasquilla', 'Murillo', 'Córdoba', 'Bárcenas', 'Díaz', 'Escobar', 'Blackman', 'Davis', 'Mosquera', 'Mejía', 'Miller', 'Martínez', 'Gondola', 'Harvey'],
    },

    // Western Europe
    ENG: {
        firstNames: ['Harry', 'Oliver', 'Jack', 'George', 'Charlie', 'Alfie', 'Callum', 'Connor', 'Harvey', 'Lewis', 'Morgan', 'Ben', 'Sam', 'Mason', 'James', 'Liam'],
        lastNames: ['Taylor', 'Wright', 'Walker', 'Edwards', 'Harrison', 'Bennett', 'Cooper', 'Ward', 'Turner', 'Mitchell', 'Cook', 'Hughes', 'Fletcher', 'Barker', 'Atkinson', 'Shaw'],
    },
    SCO: {
        firstNames: ['Callum', 'Stuart', 'Scott', 'Liam', 'Ryan', 'Lewis', 'Billy', 'Kieran', 'Grant', 'Fraser', 'Craig', 'Ross', 'Alistair', 'Jamie', 'Connor'],
        lastNames: ['MacLeod', 'Campbell', 'Stewart', 'Murray', 'Fraser', 'Wallace', 'Hamilton', 'Reid', 'Mackenzie', 'Cameron', 'Ferguson', 'Thomson', 'Crawford', 'Boyd', 'Johnston'],
    },
    WAL: {
        firstNames: ['Gareth', 'Aaron', 'Ben', 'Dan', 'Joe', 'Harry', 'Brennan', 'Neco', 'Rhys', 'Owen', 'Morgan', 'Dylan', 'Tom', 'Ethan', 'Kieffer'],
        lastNames: ['Davies', 'Williams', 'Evans', 'Roberts', 'Thomas', 'Jones', 'Morgan', 'Jenkins', 'Pritchard', 'Lloyd', 'Griffiths', 'Hughes', 'Edwards', 'Owen', 'Lewis'],
    },
    IRL: {
        firstNames: ['Seamus', 'Caoimhín', 'Dara', 'Shane', 'Callum', 'Jason', 'Evan', 'Troy', 'Ryan', 'Adam', 'Conor', 'Ciarán', 'Ronan', 'Niall', 'Eoin'],
        lastNames: ['O’Brien', 'Murphy', 'Kelly', 'Sullivan', 'Walsh', 'Byrne', 'Ryan', 'Gallagher', 'Doherty', 'Collins', 'Doyle', 'Brennan', 'McCarthy', 'Kavanagh', 'Nolan'],
    },
    NIR: {
        firstNames: ['Conor', 'Jonny', 'Bailey', 'Paddy', 'Stuart', 'Josh', 'Niall', 'Shea', 'Trai', 'Gavin', 'Callum', 'Liam', 'Kyle', 'Aaron'],
        lastNames: ['Bradley', 'McNair', 'Dallas', 'Magennis', 'McGinn', 'Hume', 'Charles', 'Hazard', 'McCann', 'Smyth', 'Ferguson', 'Boyd', 'Thompson', 'Cathcart'],
    },
    ESP: {
        firstNames: ['Pablo', 'Álvaro', 'Carlos', 'Hugo', 'Sergio', 'Marc', 'Dani', 'Alejandro', 'Iker', 'Javier', 'Adrián', 'Gonzalo', 'Raúl', 'Unai', 'Martín', 'Mateo'],
        lastNames: ['Serrano', 'Navarro', 'Domínguez', 'Vázquez', 'Gil', 'Romero', 'Torres', 'Morales', 'Delgado', 'Cano', 'Blanco', 'Garrido', 'Molina', 'Castro', 'Ibáñez', 'Ramos'],
    },
    POR: {
        firstNames: ['Diogo', 'João', 'Gonçalo', 'Tiago', 'Rúben', 'Pedro', 'Nuno', 'Rafael', 'André', 'Francisco', 'Rodrigo', 'Martim', 'Vítor', 'Henrique', 'Duarte'],
        lastNames: ['Silva', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Martins', 'Rodrigues', 'Fernandes', 'Gonçalves', 'Sousa', 'Gomes', 'Lopes', 'Marques', 'Ribeiro', 'Teixeira'],
    },
    FRA: {
        firstNames: ['Lucas', 'Théo', 'Hugo', 'Mathis', 'Enzo', 'Antoine', 'Clément', 'Bastien', 'Adrien', 'Julien', 'Maxime', 'Kylian', 'Rayan', 'Moussa', 'Yanis', 'Romain'],
        lastNames: ['Laurent', 'Lefebvre', 'Moreau', 'Girard', 'Mercier', 'Fournier', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Chevalier', 'Gauthier', 'Blanc', 'Perrin', 'Marchand', 'Faure'],
    },
    GER: {
        firstNames: ['Lukas', 'Jonas', 'Tim', 'Maximilian', 'Leon', 'Felix', 'Niklas', 'Tobias', 'Julian', 'Jan', 'Paul', 'Moritz', 'Fabian', 'Florian', 'Bastian', 'Finn'],
        lastNames: ['Weber', 'Schneider', 'Fischer', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Neumann', 'Zimmermann'],
    },
    ITA: {
        firstNames: ['Lorenzo', 'Matteo', 'Federico', 'Alessandro', 'Andrea', 'Marco', 'Davide', 'Riccardo', 'Simone', 'Giacomo', 'Nicolò', 'Filippo', 'Tommaso', 'Mattia', 'Luca', 'Gabriele'],
        lastNames: ['Rossi', 'Bianchi', 'Conti', 'Moretti', 'Esposito', 'Ricci', 'Marino', 'Greco', 'Lombardi', 'Fontana', 'Santoro', 'De Luca', 'Rinaldi', 'Ferrari', 'Galli', 'Caruso'],
    },
    NED: {
        firstNames: ['Daan', 'Sem', 'Bram', 'Stijn', 'Thijs', 'Luuk', 'Tijmen', 'Koen', 'Jeroen', 'Niels', 'Ruben', 'Sander', 'Lars', 'Maarten', 'Wouter'],
        lastNames: ['de Vries', 'Jansen', 'van den Berg', 'Bakker', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos', 'Peters', 'Hendriks', 'Koster'],
    },
    BEL: {
        firstNames: ['Arthur', 'Louis', 'Noah', 'Wout', 'Kobe', 'Simon', 'Thibault', 'Bram', 'Mathieu', 'Dries', 'Nicolas', 'Thomas', 'Cédric', 'Jelle', 'Maarten'],
        lastNames: ['Peeters', 'Janssens', 'Maes', 'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Vermeulen', 'Pauwels', 'Hermans', 'Lambert', 'Dubois'],
    },
    SUI: {
        firstNames: ['Noah', 'Luca', 'Matteo', 'Leon', 'Janis', 'Fabian', 'Jonas', 'Nico', 'Loris', 'Cédric', 'Bastien', 'Silvan', 'Sandro', 'Michel'],
        lastNames: ['Keller', 'Bühler', 'Steiner', 'Moser', 'Brunner', 'Baumann', 'Widmer', 'Graf', 'Roth', 'Schmid', 'Wyss', 'Zimmermann', 'Frei', 'Huber'],
    },
    AUT: {
        firstNames: ['Lukas', 'Tobias', 'Florian', 'Stefan', 'Philipp', 'Christoph', 'Marco', 'Sebastian', 'Michael', 'Maximilian', 'David', 'Patrick', 'Julian', 'Fabian'],
        lastNames: ['Gruber', 'Huber', 'Bauer', 'Wagner', 'Müller', 'Pichler', 'Moser', 'Steiner', 'Hofer', 'Berger', 'Mayer', 'Fuchs', 'Leitner', 'Koller'],
    },

    // Northern Europe
    NOR: {
        firstNames: ['Henrik', 'Sander', 'Kristoffer', 'Morten', 'Anders', 'Emil', 'Jonas', 'Håkon', 'Magnus', 'Tobias', 'Mathias', 'Kasper', 'Vegard', 'Olav'],
        lastNames: ['Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Kristiansen', 'Jensen', 'Karlsen', 'Solberg', 'Bakken', 'Haugen', 'Eriksen'],
    },
    DEN: {
        firstNames: ['Mikkel', 'Kasper', 'Rasmus', 'Anders', 'Jonas', 'Oliver', 'Emil', 'Frederik', 'Mads', 'Lukas', 'Nikolaj', 'Victor', 'Christian', 'Magnus'],
        lastNames: ['Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Christensen', 'Larsen', 'Sørensen', 'Rasmussen', 'Møller', 'Jørgensen', 'Knudsen', 'Madsen', 'Kristensen'],
    },
    SWE: {
        firstNames: ['Filip', 'Emil', 'Oskar', 'Viktor', 'Gustav', 'Elias', 'Albin', 'Jesper', 'Mattias', 'Sebastian', 'Linus', 'Anton', 'Ludvig', 'Hugo'],
        lastNames: ['Andersson', 'Johansson', 'Karlsson', 'Nilsson', 'Eriksson', 'Larsson', 'Olsson', 'Persson', 'Svensson', 'Gustafsson', 'Bergström', 'Lindqvist', 'Holm', 'Forsberg'],
    },
    FIN: {
        firstNames: ['Teemu', 'Lukas', 'Joel', 'Glen', 'Oliver', 'Rasmus', 'Onni', 'Miro', 'Benjamin', 'Ilmari', 'Pyry', 'Jere', 'Kaan', 'Santeri'],
        lastNames: ['Korhonen', 'Virtanen', 'Mäkinen', 'Nieminen', 'Hämäläinen', 'Laine', 'Heikkinen', 'Koskinen', 'Järvinen', 'Lehtonen', 'Salonen', 'Väisänen', 'Pukki', 'Niskanen'],
    },
    ISL: {
        firstNames: ['Aron', 'Gylfi', 'Jóhann', 'Hörður', 'Sverrir', 'Birkir', 'Arnór', 'Hákon', 'Orri', 'Kristian', 'Daníel', 'Victor', 'Albert', 'Ísak'],
        lastNames: ['Jónsson', 'Sigurðsson', 'Guðmundsson', 'Magnússon', 'Gunnarsson', 'Einarsson', 'Bjarnason', 'Þórsson', 'Halldórsson', 'Kristjánsson', 'Ingason', 'Pálsson'],
    },

    // Central / Eastern Europe & Balkans & Caucasus
    POL: {
        firstNames: ['Jakub', 'Kacper', 'Mateusz', 'Piotr', 'Kamil', 'Michał', 'Dawid', 'Bartosz', 'Sebastian', 'Karol', 'Jan', 'Paweł', 'Tomasz', 'Szymon'],
        lastNames: ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Kowalczyk', 'Zieliński', 'Szymański', 'Woźniak', 'Kozłowski', 'Jankowski', 'Mazur', 'Kwiatkowski', 'Kaczmarek'],
    },
    CZE: {
        firstNames: ['Tomáš', 'Lukáš', 'Jakub', 'Jan', 'Ondřej', 'Patrik', 'Adam', 'Matěj', 'Václav', 'Michal', 'David', 'Martin', 'Petr', 'Filip'],
        lastNames: ['Novák', 'Svoboda', 'Novotný', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý', 'Horák', 'Němec', 'Marek', 'Pospíšil', 'Hájek', 'Král'],
    },
    SVK: {
        firstNames: ['Marek', 'Milan', 'Juraj', 'Lukáš', 'Ondrej', 'Tomáš', 'Dávid', 'Stanislav', 'Martin', 'Peter', 'Róbert', 'Patrik', 'Denis', 'Adam'],
        lastNames: ['Varga', 'Kováč', 'Tóth', 'Nagy', 'Baláž', 'Horváth', 'Škriniar', 'Kucka', 'Duda', 'Lobotka', 'Boženík', 'Šatka', 'Haraslín', 'Hancko'],
    },
    HUN: {
        firstNames: ['Dominik', 'Roland', 'Barnabás', 'Attila', 'Willi', 'Péter', 'Ádám', 'Milos', 'András', 'Bence', 'Dániel', 'Zsolt', 'Botond', 'László'],
        lastNames: ['Nagy', 'Kovács', 'Tóth', 'Szabó', 'Horváth', 'Varga', 'Kiss', 'Molnár', 'Németh', 'Farkas', 'Balogh', 'Sallai', 'Gazdag', 'Schäfer'],
    },
    CRO: {
        firstNames: ['Luka', 'Mateo', 'Ivan', 'Josip', 'Mario', 'Lovro', 'Borna', 'Andrej', 'Bruno', 'Dominik', 'Nikola', 'Marko', 'Martin', 'Ante'],
        lastNames: ['Horvat', 'Kovačević', 'Babić', 'Marić', 'Jurić', 'Novak', 'Kovačić', 'Vuković', 'Marković', 'Knežević', 'Petrović', 'Pavlović', 'Radić', 'Matković'],
    },
    SRB: {
        firstNames: ['Dušan', 'Aleksandar', 'Sergej', 'Filip', 'Nikola', 'Lazar', 'Strahinja', 'Saša', 'Predrag', 'Marko', 'Nemanja', 'Ivan', 'Andrija', 'Uroš'],
        lastNames: ['Jovanović', 'Petrović', 'Nikolić', 'Marković', 'Đorđević', 'Stojanović', 'Ilić', 'Stanković', 'Pavlović', 'Milinković', 'Mitrović', 'Kostić', 'Lukić', 'Maksimović'],
    },
    SVN: {
        firstNames: ['Jan', 'Benjamin', 'Andraž', 'Jaka', 'Adam', 'Timi', 'Petar', 'Erik', 'Jon', 'Miha', 'Žan', 'Vanja', 'Luka', 'Nino'],
        lastNames: ['Novak', 'Horvat', 'Kovačič', 'Krajnc', 'Zupančič', 'Potočnik', 'Kovač', 'Mlakar', 'Vidmar', 'Kos', 'Bijol', 'Šporar', 'Karničnik', 'Elsnik'],
    },
    BIH: {
        firstNames: ['Edin', 'Ermedin', 'Amar', 'Anel', 'Sead', 'Benjamin', 'Dennis', 'Rade', 'Nikola', 'Jusuf', 'Haris', 'Tarik', 'Armin', 'Dario'],
        lastNames: ['Hodžić', 'Hadžić', 'Kovačević', 'Babić', 'Delić', 'Begić', 'Kolašinac', 'Dedić', 'Ahmedhodžić', 'Tahirović', 'Krunić', 'Mujakić', 'Bašić', 'Vasilj'],
    },
    ALB: {
        firstNames: ['Berat', 'Elseid', 'Armando', 'Kristjan', 'Nedim', 'Ylber', 'Marash', 'Arbër', 'Rey', 'Taulant', 'Jasir', 'Etrit', 'Thomas', 'Mario'],
        lastNames: ['Hoxha', 'Prifti', 'Shehu', 'Dervishi', 'Beka', 'Krasniqi', 'Hysaj', 'Djimsiti', 'Asllani', 'Ramadani', 'Bajrami', 'Manaj', 'Kumbulla', 'Mitaj'],
    },
    KOS: {
        firstNames: ['Amir', 'Vedat', 'Milot', 'Edon', 'Mërgim', 'Arijanet', 'Fidan', 'Florent', 'Elvis', 'Valon', 'Lumbardh', 'Donat', 'Besar', 'Lindon'],
        lastNames: ['Rrahmani', 'Muriqi', 'Rashica', 'Berisha', 'Vojvoda', 'Aliti', 'Hadergjonaj', 'Muslija', 'Dellova', 'Krasniqi', 'Bytyqi', 'Shala', 'Gashi', 'Zeqiri'],
    },
    MKD: {
        firstNames: ['Elif', 'Enis', 'Bojan', 'Stole', 'Ezjan', 'Visar', 'Tihomir', 'Darko', 'Jani', 'Milan', 'Stefan', 'Aleksandar', 'David', 'Luka'],
        lastNames: ['Elmas', 'Bardhi', 'Miovski', 'Dimitrievski', 'Alioski', 'Musliu', 'Kostadinov', 'Velkovski', 'Churlinov', 'Atanasov', 'Ristovski', 'Trajkovski', 'Serafimov', 'Daci'],
    },
    ROU: {
        firstNames: ['Nicolae', 'Radu', 'Răzvan', 'Dennis', 'Valentin', 'Andrei', 'Marius', 'Florin', 'Horațiu', 'Ianis', 'Denis', 'Darius', 'Nicușor', 'Vlad'],
        lastNames: ['Popescu', 'Ionescu', 'Popa', 'Radu', 'Dumitru', 'Stan', 'Stoica', 'Gheorghe', 'Marin', 'Stanciu', 'Drăgușin', 'Rațiu', 'Bancu', 'Olaru'],
    },
    UKR: {
        firstNames: ['Oleksandr', 'Mykhailo', 'Heorhiy', 'Illia', 'Vitaliy', 'Viktor', 'Artem', 'Roman', 'Taras', 'Anatoliy', 'Andriy', 'Volodymyr', 'Denys', 'Serhiy'],
        lastNames: ['Shevchenko', 'Kovalenko', 'Bondarenko', 'Tkachenko', 'Kravchenko', 'Melnyk', 'Savchenko', 'Rudenko', 'Zinchenko', 'Sudakov', 'Tsygankov', 'Zabarnyi', 'Brazhko', 'Shaparenko'],
    },
    RUS: {
        firstNames: ['Aleksandr', 'Matvey', 'Aleksei', 'Fyodor', 'Ivan', 'Dmitri', 'Maksim', 'Sergei', 'Arsen', 'Igor', 'Nikita', 'Kirill', 'Daniil', 'Konstantin'],
        lastNames: ['Smirnov', 'Ivanov', 'Kuznetsov', 'Sokolov', 'Popov', 'Lebedev', 'Kozlov', 'Novikov', 'Morozov', 'Petrov', 'Volkov', 'Golovin', 'Safonov', 'Tyukavin'],
    },
    GRE: {
        firstNames: ['Kostas', 'Vangelis', 'Tasos', 'Fotis', 'Georgios', 'Odysseas', 'Petros', 'Dimitris', 'Panagiotis', 'Christos', 'Stefanos', 'Nikos', 'Andreas', 'Giannis'],
        lastNames: ['Papadopoulos', 'Vlahodimos', 'Tsimikas', 'Mavropanos', 'Koulierakis', 'Bakasetas', 'Ioannidis', 'Masouras', 'Mantalos', 'Tzolis', 'Retsos', 'Pelkas', 'Kourbelis', 'Giannakis'],
    },
    TUR: {
        firstNames: ['Hakan', 'Arda', 'Kenan', 'Orkun', 'Ferdi', 'Kerem', 'Barış', 'İsmail', 'Merih', 'Mert', 'Kaan', 'Yunus', 'Salih', 'Semih'],
        lastNames: ['Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Koç', 'Güler', 'Aktürkoğlu'],
    },
    GEO: {
        firstNames: ['Giorgi', 'Khvicha', 'Georges', 'Zuriko', 'Otar', 'Guram', 'Lasha', 'Saba', 'Anzor', 'Budu', 'Luka', 'Levan', 'Irakli', 'Tornike'],
        lastNames: ['Mamardashvili', 'Mikautadze', 'Davitashvili', 'Kiteishvili', 'Kochorashvili', 'Kashia', 'Kakabadze', 'Dvali', 'Lochoshvili', 'Zivzivadze', 'Mekvabishvili', 'Shengelia'],
    },
    ARM: {
        firstNames: ['Henrikh', 'Eduard', 'Lucas', 'Tigran', 'Vahan', 'Nair', 'Georgiy', 'Styopa', 'Ugochukwu', 'Varazdat', 'Grant', 'Artak', 'Kamo', 'Edgar'],
        lastNames: ['Spertsyan', 'Barseghyan', 'Bichakhchyan', 'Tiknizyan', 'Haroyan', 'Iwu', 'Ranos', 'Hovhannisyan', 'Dashyan', 'Mkrtchyan', 'Sevikyan', 'Zelarayán'],
    },

    // Africa
    EGY: {
        firstNames: ['Mohamed', 'Omar', 'Mostafa', 'Tarek', 'Ahmed', 'Mahmoud', 'Ramy', 'Yasser', 'Marwan', 'Emam', 'Hamdy', 'Hussein', 'Ibrahim', 'Zizo'],
        lastNames: ['Marmoush', 'El-Shenawy', 'Abdelmonem', 'Rabia', 'Hegazi', 'Fathy', 'Attia', 'Ashour', 'Trezeguet', 'Hany', 'Shahat', 'Adel', 'Sobhi', 'Koka'],
    },
    MAR: {
        firstNames: ['Achraf', 'Yassine', 'Noussair', 'Sofyan', 'Azzedine', 'Hakim', 'Bilal', 'Brahim', 'Nayef', 'Youssef', 'Soufiane', 'Amine', 'Chadi', 'Ilias'],
        lastNames: ['Bounou', 'Hakimi', 'Mazraoui', 'Aguerd', 'Amrabat', 'Ounahi', 'En-Nesyri', 'El Khannouss', 'Saiss', 'Ben Seghir', 'Rahimi', 'Adli', 'Riad', 'Attiyat-Allah'],
    },
    TUN: {
        firstNames: ['Youssef', 'Ellyes', 'Aïssa', 'Hannibal', 'Montassar', 'Ali', 'Mohamed', 'Hamza', 'Seifeddine', 'Naim', 'Dylan', 'Wajdi', 'Yan', 'Amor'],
        lastNames: ['Msakni', 'Skhiri', 'Laïdouni', 'Mejbri', 'Talbi', 'Meriah', 'Abdi', 'Ben Romdhane', 'Jaziri', 'Sliti', 'Kechrida', 'Dahmen', 'Valery', 'Rafia'],
    },
    ALG: {
        firstNames: ['Riyad', 'Ismaël', 'Ramy', 'Aïssa', 'Youcef', 'Amine', 'Baghdad', 'Hicham', 'Fares', 'Houssem', 'Rayan', 'Nabil', 'Mohamed', 'Yacine'],
        lastNames: ['Bennacer', 'Bensebaini', 'Mandi', 'Atal', 'Ait-Nouri', 'Boudaoui', 'Chaïbi', 'Gouiri', 'Amoura', 'Bounedjah', 'Bentaleb', 'Aouar', 'Zerrouki', 'Brahimi'],
    },
    SEN: {
        firstNames: ['Sadio', 'Kalidou', 'Edouard', 'Idrissa', 'Pape', 'Ismaïla', 'Nicolas', 'Habib', 'Lamine', 'Moussa', 'Krépin', 'Abdou', 'Boulaye', 'Pathé'],
        lastNames: ['Koulibaly', 'Mendy', 'Gueye', 'Sarr', 'Ndiaye', 'Diallo', 'Niakhaté', 'Camara', 'Jakobs', 'Diatta', 'Ciss', 'Diarra', 'Faye', 'Diop'],
    },
    NGA: {
        firstNames: ['Victor', 'Ademola', 'Alex', 'Wilfred', 'Calvin', 'Ola', 'Frank', 'Samuel', 'Taiwo', 'Kelechi', 'Moses', 'Stanley', 'Raphael', 'Tolu'],
        lastNames: ['Osimhen', 'Lookman', 'Iwobi', 'Ndidi', 'Bassey', 'Aina', 'Onyeka', 'Chukwueze', 'Awoniyi', 'Simon', 'Ajayi', 'Troost-Ekong', 'Onyedika', 'Nwabali'],
    },
    CIV: {
        firstNames: ['Franck', 'Sébastien', 'Evan', 'Nicolas', 'Simon', 'Oumar', 'Odilon', 'Wilfried', 'Jean', 'Ibrahim', 'Karim', 'Seko', 'Amad', 'Hamed'],
        lastNames: ['Kessié', 'Ndicka', 'Kossounou', 'Sangaré', 'Fofana', 'Adingra', 'Pépé', 'Konaté', 'Diomande', 'Singo', 'Konan', 'Boga', 'Diakité', 'Traoré'],
    },
    GHA: {
        firstNames: ['Mohammed', 'Thomas', 'Iñaki', 'Jordan', 'Abdul', 'Tariq', 'Gideon', 'Alexander', 'Kamaldeen', 'Ernest', 'Salis', 'Alidu', 'Antoine', 'Lawrence'],
        lastNames: ['Kudus', 'Partey', 'Williams', 'Ayew', 'Mensah', 'Djiku', 'Salisu', 'Lamptey', 'Semenyo', 'Fatawu', 'Nuamah', 'Sulemana', 'Seidu', 'Ati-Zigi'],
    },
    CMR: {
        firstNames: ['André', 'Bryan', 'Vincent', 'Frank', 'Eric', 'Christian', 'Karl', 'Jean-Charles', 'Christopher', 'Nouhou', 'Olivier', 'Martin', 'Carlos', 'Georges'],
        lastNames: ['Onana', 'Anguissa', 'Mbeumo', 'Aboubakar', 'Choupo-Mot', 'Bassogog', 'Castelletto', 'Wooh', 'Tolo', 'Ntcham', 'Hongla', 'Baleba', 'Ngamaleu', 'Nkoudou'],
    },
    MLI: {
        firstNames: ['Yves', 'Amadou', 'Hamari', 'Lassine', 'Cheick', 'Mohamed', 'Sekou', 'El Bilal', 'Kamory', 'Falaye', 'Boubakar', 'Djigui', 'Mamadou', 'Nene'],
        lastNames: ['Bissouma', 'Haidara', 'Traoré', 'Sinayoko', 'Doucouré', 'Camara', 'Koïta', 'Touré', 'Doumbia', 'Sacko', 'Kouyaté', 'Diarra', 'Fofana', 'Dorgeles'],
    },
    GUI: {
        firstNames: ['Serhou', 'Naby', 'Amadou', 'Issiaga', 'Mouctar', 'Mohamed', 'Ilaix', 'Abdoulaye', 'François', 'Morgan', 'Aguibou', 'Saïdou', 'Ibrahima'],
        lastNames: ['Guirassy', 'Keïta', 'Diawara', 'Sylla', 'Diakhaby', 'Bayo', 'Moriba', 'Touré', 'Kamano', 'Guilavogui', 'Camara', 'Sow', 'Conte', 'Cissé'],
    },
    COD: {
        firstNames: ['Chancel', 'Yoane', 'Arthur', 'Cédric', 'Simon', 'Gael', 'Aaron', 'Samuel', 'Theo', 'Charles', 'Ngal’ayel', 'Meshack', 'Edo', 'Lionel'],
        lastNames: ['Mbemba', 'Wissa', 'Masuaku', 'Bakambu', 'Banza', 'Kakuta', 'Tshibola', 'Moutoussamy', 'Bongonda', 'Pickel', 'Mukau', 'Elia', 'Kayembe', 'Mpasi'],
    },
    ZIM: {
        firstNames: ['Marshall', 'Marvelous', 'Tino', 'Knowledge', 'Jordan', 'Tawanda', 'Divine', 'Gerald', 'Walter', 'Teenage', 'Munashe', 'Andy', 'Khama', 'Prince'],
        lastNames: ['Munetsi', 'Nakamba', 'Kadewere', 'Musona', 'Zemura', 'Chirewa', 'Lunga', 'Takwara', 'Musabi', 'Hadebe', 'Garananga', 'Rinomhota', 'Billiat', 'Dube'],
    },
    ANG: {
        firstNames: ['Gelson', 'Mabululu', 'Zito', 'Fredy', 'Bastos', 'Clinton', 'Kialonda', 'Núrio', 'Manuel', 'Randy', 'Jérémie', 'Eddie', 'Pedro', 'Neblú'],
        lastNames: ['Dala', 'Luvumbo', 'Gaspar', 'Quissanga', 'Mata', 'Fortuna', 'Show', 'Nteka', 'Estrela', 'Bela', 'Afonso', 'Bondo', 'Cruz', 'Buatu'],
    },
    BFA: {
        firstNames: ['Edmond', 'Bertrand', 'Issa', 'Dango', 'Gustavo', 'Blati', 'Hervé', 'Steeve', 'Mohamed', 'Nasser', 'Hassane', 'Abdoul', 'Cedric', 'Lassina'],
        lastNames: ['Tapsoba', 'Traoré', 'Kaboré', 'Ouattara', 'Sangaré', 'Touré', 'Koffi', 'Yago', 'Konaté', 'Djiga', 'Bandé', 'Ouédraogo', 'Badolo', 'Nikiema'],
    },
    GAB: {
        firstNames: ['Pierre-Emerick', 'Denis', 'Mario', 'Guélor', 'Bruno', 'Jim', 'Aaron', 'Shavy', 'Anthony', 'Johann', 'Didier', 'Urie', 'Jacques', 'Lloyd'],
        lastNames: ['Bouanga', 'Lemina', 'Kanga', 'Ecuele', 'Allevinah', 'Boupendza', 'Babicka', 'Oyono', 'Obiang', 'Ndong', 'Michel', 'Mfa', 'Appindangoyé', 'Palun'],
    },
    TOG: {
        firstNames: ['Djené', 'Kodjo', 'Ihlas', 'Karim', 'Kevin', 'Roger', 'Alaixys', 'Loïc', 'Kennedy', 'Klidjé', 'Mansour', 'Sadik', 'Wassiou', 'Josué'],
        lastNames: ['Dakonam', 'Laba', 'Bebou', 'Dermane', 'Denkey', 'Aholou', 'Romao', 'Bessile', 'Boateng', 'Atte', 'Agbagno', 'Ouro', 'Kouyara', 'Narey'],
    },
    RSA: {
        firstNames: ['Ronwen', 'Themba', 'Percy', 'Teboho', 'Khuliso', 'Aubrey', 'Mothobi', 'Sphephelo', 'Evidence', 'Lyle', 'Siyabonga', 'Grant', 'Iqraam', 'Thapelo'],
        lastNames: ['Williams', 'Zwane', 'Tau', 'Mokoena', 'Mudau', 'Modiba', 'Mvala', 'Sithole', 'Makgopa', 'Foster', 'Ngezana', 'Kekana', 'Rayners', 'Morena'],
    },

    // Asia, Middle East & Oceania
    JPN: {
        firstNames: ['Takefusa', 'Kaoru', 'Ritsu', 'Wataru', 'Daichi', 'Takumi', 'Ao', 'Ko', 'Yukinari', 'Keito', 'Ayase', 'Hidemasa', 'Zion', 'Koki'],
        lastNames: ['Sato', 'Takahashi', 'Tanaka', 'Watanabe', 'Kobayashi', 'Yamamoto', 'Nakamura', 'Kato', 'Yoshida', 'Yamada', 'Sasaki', 'Suzuki', 'Kimura', 'Hayashi', 'Morita', 'Machida'],
    },
    KOR: {
        firstNames: ['Min-jae', 'Kang-in', 'Hee-chan', 'In-beom', 'Jae-sung', 'Young-woo', 'Jin-su', 'Gue-sung', 'Hyeon-gyu', 'Hyun-woo', 'Jun-ho', 'Seung-ho', 'Min-kyu', 'Dong-gyeong'],
        lastNames: ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Han', 'Shin', 'Kwon', 'Hwang', 'Song', 'Paik'],
    },
    IRN: {
        firstNames: ['Mehdi', 'Sardar', 'Saman', 'Alireza', 'Milad', 'Saeid', 'Omid', 'Ramin', 'Hossein', 'Morteza', 'Rouzbeh', 'Mohammad', 'Shoja', 'Ali'],
        lastNames: ['Taremi', 'Azmoun', 'Ghoddos', 'Beiranvand', 'Mohammadi', 'Ezatolahi', 'Noorafkan', 'Rezaeian', 'Kanaani', 'Pouraliganji', 'Cheshmi', 'Mohebi', 'Gholizadeh', 'Hosseini'],
    },
    KSA: {
        firstNames: ['Salem', 'Saleh', 'Firas', 'Saud', 'Hassan', 'Ali', 'Mohamed', 'Nasser', 'Sultan', 'Abdullah', 'Musab', 'Nawaf', 'Faisal', 'Yasser'],
        lastNames: ['Al-Dawsari', 'Al-Shehri', 'Al-Buraikan', 'Abdulhamid', 'Al-Tambakti', 'Al-Bulayhi', 'Kanno', 'Al-Malki', 'Al-Ghannam', 'Al-Harbi', 'Al-Juwayr', 'Al-Aqidi', 'Al-Ghamdi', 'Al-Shahrani'],
    },
    UAE: {
        firstNames: ['Ali', 'Khalifa', 'Yahya', 'Harib', 'Abdalla', 'Tahnoon', 'Sultan', 'Khaled', 'Zayed', 'Majed', 'Mohamed', 'Eisa', 'Bader', 'Rashed'],
        lastNames: ['Mabkhout', 'Al-Hammadi', 'Al-Ghassani', 'Suhail', 'Ramadan', 'Al-Zaabi', 'Adil', 'Ibrahim', 'Al-Balushi', 'Al-Mansoori', 'Al-Hashimi', 'Salmeen', 'Al-Attas', 'Khasif'],
    },
    QAT: {
        firstNames: ['Akram', 'Almoez', 'Hassan', 'Tarek', 'Jassem', 'Mohammed', 'Meshaal', 'Bassam', 'Pedro', 'Homam', 'Ismail', 'Karim', 'Abdelaziz', 'Ahmed'],
        lastNames: ['Afif', 'Al-Haydos', 'Salman', 'Gaber', 'Waad', 'Barsham', 'Al-Rawi', 'Ahmed', 'Boudiaf', 'Hatem', 'Al-Ahrak', 'Muntari', 'Al-Ganehi', 'Fathi'],
    },
    AUS: {
        firstNames: ['Mathew', 'Harry', 'Jackson', 'Mitchell', 'Craig', 'Keanu', 'Connor', 'Riley', 'Ajdin', 'Aziz', 'Jordan', 'Cameron', 'Joe', 'Nestory'],
        lastNames: ['Ryan', 'Souttar', 'Irvine', 'Duke', 'Goodwin', 'Baccus', 'Metcalfe', 'McGree', 'Hrustic', 'Behich', 'Bos', 'Burgess', 'Gauci', 'Rowles'],
    },
    NZL: {
        firstNames: ['Chris', 'Liberato', 'Marko', 'Matthew', 'Nando', 'Michael', 'Tyler', 'Elijah', 'Callum', 'Tim', 'Finn', 'Alex', 'Ben', 'Max'],
        lastNames: ['Cacace', 'Stamenic', 'Garbett', 'Pijnaker', 'Boxall', 'Bindon', 'Just', 'McCowatt', 'Payne', 'Rufer', 'Waine', 'Singh', 'Old', 'Bell'],
    },
    ISR: {
        firstNames: ['Oscar', 'Manor', 'Liel', 'Omri', 'Eli', 'Dor', 'Raz', 'Neta', 'Gabi', 'Tai', 'Anan', 'Mohammad', 'Daniel', 'Shon'],
        lastNames: ['Gloukh', 'Solomon', 'Abada', 'Gandelman', 'Dasa', 'Peretz', 'Shlomo', 'Lavi', 'Kanichowsky', 'Baribo', 'Khalaili', 'Abu Fani', 'Nachmias', 'Goldberg'],
    },
    OTHER: {
        firstNames: ['Alex', 'Daniel', 'Marco', 'Lucas', 'David', 'Victor', 'Adrian', 'Stefan', 'Martin', 'Samuel'],
        lastNames: ['Mendoza', 'Keller', 'Santos', 'Novak', 'Laurent', 'Costa', 'Fischer', 'Rossi', 'Silva', 'Moreau'],
    },
};

const seededIndex = (seed: number, mod: number): number => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    const frac = x - Math.floor(x);
    return Math.abs(Math.floor(frac * mod)) % mod;
};

/**
 * Picks a culturally authentic full & abbreviated name for a given nationality.
 * Uses a deterministic hash when `seed` is provided so generated squads remain reproducible.
 */
export function pickCulturalName(
    nationality: PlayerNationality,
    options?: { seed?: number; abbreviated?: boolean }
): { firstName: string; lastName: string; fullName: string; displayName: string } {
    const pool = NATIONALITY_NAME_POOLS[nationality] || NATIONALITY_NAME_POOLS.OTHER;
    const fIdx = options?.seed !== undefined
        ? seededIndex(options.seed * 7 + 3, pool.firstNames.length)
        : Math.floor(Math.random() * pool.firstNames.length);
    const lIdx = options?.seed !== undefined
        ? seededIndex(options.seed * 13 + 17, pool.lastNames.length)
        : Math.floor(Math.random() * pool.lastNames.length);

    const firstName = pool.firstNames[fIdx];
    const lastName = pool.lastNames[lIdx];
    const fullName = `${firstName} ${lastName}`;
    const initial = firstName.charAt(0).toUpperCase();
    const displayName = options?.abbreviated ? `${initial}. ${lastName}` : fullName;

    return { firstName, lastName, fullName, displayName };
}
